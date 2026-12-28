package dev.pages.limitbreak_ascent

import android.content.Context
import android.os.RemoteException
import androidx.health.connect.client.HealthConnectClient
import kotlinx.coroutines.delay
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.roundToLong
import org.json.JSONArray
import org.json.JSONObject

/**
 * Optional, read-only Health Connect adapter for the dedicated Android app.
 * Mirrors native/ios/HealthKitReader.swift: explicit review consent before read,
 * 30-day maximum query window, merged non-overlapping sleep intervals split at midnight.
 */
class HealthConnectReader(private val context: Context) {
    private var reviewedScopes: Set<String> = emptySet()

    fun isAvailable(): Boolean = try {
        HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    } catch (_: Throwable) {
        false
    }

    private suspend fun <T> withRetry(block: suspend () -> T): T {
        var attempt = 0
        var backoffMs = 300L
        while (true) {
            try {
                return block()
            } catch (err: RemoteException) {
                attempt++
                if (attempt >= 3) throw err
                delay(backoffMs)
                backoffMs *= 2
            }
        }
    }

    fun permissionsFor(scopes: Set<String>): Set<String> = buildSet {
        if ("workouts" in scopes) add(HealthPermission.getReadPermission(ExerciseSessionRecord::class))
        if ("steps" in scopes) add(HealthPermission.getReadPermission(StepsRecord::class))
        if ("distance" in scopes) add(HealthPermission.getReadPermission(DistanceRecord::class))
        if ("sleep" in scopes) add(HealthPermission.getReadPermission(SleepSessionRecord::class))
    }

    fun writeExercisePermission(): String =
        HealthPermission.getWritePermission(ExerciseSessionRecord::class)

    suspend fun hasWritePermission(): Boolean {
        if (!isAvailable()) return false
        val granted = HealthConnectClient.getOrCreate(context)
            .permissionController
            .getGrantedPermissions()
        return writeExercisePermission() in granted
    }

    suspend fun writeWorkout(
        id: String,
        name: String,
        goal: String,
        startedMs: Long,
        endedMs: Long,
        zone: ZoneId = ZoneId.systemDefault(),
    ): Boolean {
        if (!hasWritePermission()) return false
        if (id.isBlank() || startedMs <= 0L || endedMs <= startedMs) return false
        if (endedMs - startedMs > 24L * 3_600_000L) return false
        val safeId = HealthConnectWindow.sanitizeExternalId(id)
        val startInstant = Instant.ofEpochMilli(startedMs)
        val endInstant = Instant.ofEpochMilli(endedMs)
        val exerciseType = when (goal.lowercase()) {
            "strength" -> ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING
            "mobility", "recovery" -> ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING
            "endurance" -> ExerciseSessionRecord.EXERCISE_TYPE_EXERCISE_CLASS
            else -> ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT
        }
        val record = ExerciseSessionRecord(
            startTime = startInstant,
            startZoneOffset = zone.rules.getOffset(startInstant),
            endTime = endInstant,
            endZoneOffset = zone.rules.getOffset(endInstant),
            metadata = Metadata.manualEntry(clientRecordId = "limitbreak-$safeId"),
            exerciseType = exerciseType,
            title = name.trim().ifBlank { "LIMITBREAK workout" }.take(100),
        )
        withRetry {
            HealthConnectClient.getOrCreate(context).insertRecords(listOf(record))
        }
        return true
    }

    suspend fun missingPermissions(rawScopes: List<String>): Pair<Set<String>, Set<String>> {
        require(isAvailable()) { "Health Connect is unavailable on this device." }
        val scopes = HealthConnectWindow.validateScopes(rawScopes)
        reviewedScopes = emptySet()
        val needed = permissionsFor(scopes)
        val granted = HealthConnectClient.getOrCreate(context)
            .permissionController
            .getGrantedPermissions()
        return scopes to (needed - granted)
    }

    fun markReviewed(scopes: Set<String>) {
        reviewedScopes = scopes
    }

    fun clearReviewed() {
        reviewedScopes = emptySet()
    }

    suspend fun read(
        rawScopes: List<String>,
        fromMs: Long,
        throughMs: Long,
        nowMs: Long = System.currentTimeMillis(),
        zone: ZoneId = ZoneId.systemDefault(),
    ): JSONObject {
        require(isAvailable()) { "Health Connect is unavailable on this device." }
        val scopes = HealthConnectWindow.validateScopes(rawScopes)
        require(scopes == reviewedScopes) { "Review Health Connect access before reading." }
        HealthConnectWindow.validateWindow(fromMs, throughMs, nowMs)
        reviewedScopes = emptySet()

        val client = HealthConnectClient.getOrCreate(context)
        val granted = withRetry { client.permissionController.getGrantedPermissions() }

        val fromInstant = Instant.ofEpochMilli(fromMs)
        val throughInstant = Instant.ofEpochMilli(throughMs)
        val fromDate = fromInstant.atZone(zone).toLocalDate()
        val throughDate = throughInstant.atZone(zone).toLocalDate()

        val workoutsJson = JSONArray()
        val dailyMap = LinkedHashMap<LocalDate, MutableMap<String, Any>>()

        fun dayBucket(date: LocalDate): MutableMap<String, Any> =
            dailyMap.getOrPut(date) { LinkedHashMap() }

        val workoutPerm = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
        if ("workouts" in scopes && workoutPerm in granted) {
            try {
                var pageToken: String? = null
                do {
                    val response = withRetry {
                        client.readRecords(
                            ReadRecordsRequest(
                                recordType = ExerciseSessionRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(fromInstant, throughInstant),
                                pageToken = pageToken,
                            ),
                        )
                    }
                    for (record in response.records) {
                        if (
                            record.metadata.dataOrigin.packageName == context.packageName ||
                            record.metadata.clientRecordId?.startsWith("limitbreak-") == true
                        ) {
                            continue
                        }
                        val started = record.startTime.toEpochMilli()
                        val ended = record.endTime.toEpochMilli()
                        if (started < fromMs || ended > throughMs || ended <= started) continue
                        val seconds = (ended - started) / 1000L
                        if (seconds < 1L) continue
                        val rawId = record.metadata.id
                        if (rawId.isBlank()) continue
                        val externalId = HealthConnectWindow.sanitizeExternalId(rawId)
                        workoutsJson.put(
                            JSONObject()
                                .put("uuid", externalId)
                                .put("started", started)
                                .put("ended", ended)
                                .put("seconds", seconds),
                        )
                    }
                    pageToken = response.pageToken
                } while (pageToken != null)
            } catch (_: SecurityException) {
                // Permission revoked concurrently; keep remaining granted scopes.
            }
        }

        val startLocal = fromDate.atStartOfDay()
        val endLocal = throughInstant.atZone(zone).toLocalDateTime()

        val stepsPerm = HealthPermission.getReadPermission(StepsRecord::class)
        if ("steps" in scopes && stepsPerm in granted && endLocal.isAfter(startLocal)) {
            try {
                val buckets = withRetry {
                    client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(
                            metrics = setOf(StepsRecord.COUNT_TOTAL),
                            timeRangeFilter = TimeRangeFilter.between(startLocal, endLocal),
                            timeRangeSlicer = Period.ofDays(1),
                        ),
                    )
                }
                for (bucket in buckets) {
                    val date = bucket.startTime.toLocalDate()
                    if (date.isBefore(fromDate) || date.isAfter(throughDate)) continue
                    val count = bucket.result[StepsRecord.COUNT_TOTAL] ?: continue
                    if (count >= 0L) dayBucket(date)["steps"] = count
                }
            } catch (_: SecurityException) {
            }
        }

        val distancePerm = HealthPermission.getReadPermission(DistanceRecord::class)
        if ("distance" in scopes && distancePerm in granted && endLocal.isAfter(startLocal)) {
            try {
                val buckets = withRetry {
                    client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(
                            metrics = setOf(DistanceRecord.DISTANCE_TOTAL),
                            timeRangeFilter = TimeRangeFilter.between(startLocal, endLocal),
                            timeRangeSlicer = Period.ofDays(1),
                        ),
                    )
                }
                for (bucket in buckets) {
                    val date = bucket.startTime.toLocalDate()
                    if (date.isBefore(fromDate) || date.isAfter(throughDate)) continue
                    val meters = bucket.result[DistanceRecord.DISTANCE_TOTAL]?.inMeters ?: continue
                    if (meters.isFinite() && meters >= 0.0 && meters <= 1e8) {
                        dayBucket(date)["distanceMeters"] = meters
                    }
                }
            } catch (_: SecurityException) {
            }
        }

        val sleepPerm = HealthPermission.getReadPermission(SleepSessionRecord::class)
        if ("sleep" in scopes && sleepPerm in granted) {
            try {
                val intervals = ArrayList<Pair<Long, Long>>()
                var pageToken: String? = null
                do {
                    val response = withRetry {
                        client.readRecords(
                            ReadRecordsRequest(
                                recordType = SleepSessionRecord::class,
                                timeRangeFilter = TimeRangeFilter.between(fromInstant, throughInstant),
                                pageToken = pageToken,
                            ),
                        )
                    }
                    for (record in response.records) {
                        if (record.stages.isNotEmpty()) {
                            for (stage in record.stages) {
                                if (stage.stage in ASLEEP_STAGES) {
                                    intervals.add(
                                        stage.startTime.toEpochMilli() to stage.endTime.toEpochMilli(),
                                    )
                                }
                            }
                        } else {
                            intervals.add(
                                record.startTime.toEpochMilli() to record.endTime.toEpochMilli(),
                            )
                        }
                    }
                    pageToken = response.pageToken
                } while (pageToken != null)

                val byDay = HealthConnectWindow.splitSleepByLocalDay(intervals, fromMs, throughMs, zone)
                for ((date, minutes) in byDay) {
                    if (date.isBefore(fromDate) || date.isAfter(throughDate)) continue
                    val rounded = (minutes * 100.0).roundToLong() / 100.0
                    if (rounded.isFinite() && rounded >= 0.0 && rounded <= 1560.0) {
                        dayBucket(date)["sleepMinutes"] = rounded
                    }
                }
            } catch (_: SecurityException) {
            }
        }

        val daysJson = JSONArray()
        for (date in dailyMap.keys.sorted()) {
            val values = dailyMap[date] ?: continue
            if (values.isEmpty()) continue
            val row = JSONObject().put("date", date.format(ISO_DATE))
            values["steps"]?.let { row.put("steps", it) }
            values["distanceMeters"]?.let { row.put("distanceMeters", it) }
            values["sleepMinutes"]?.let { row.put("sleepMinutes", it) }
            daysJson.put(row)
        }

        return JSONObject()
            .put("workouts", workoutsJson)
            .put("days", daysJson)
    }

    companion object {
        private val ISO_DATE: DateTimeFormatter = DateTimeFormatter.ISO_LOCAL_DATE
        private val ASLEEP_STAGES: Set<Int> = setOf(
            SleepSessionRecord.STAGE_TYPE_SLEEPING,
            SleepSessionRecord.STAGE_TYPE_LIGHT,
            SleepSessionRecord.STAGE_TYPE_DEEP,
            SleepSessionRecord.STAGE_TYPE_REM,
        )
    }
}
