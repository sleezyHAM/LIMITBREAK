package dev.pages.limitbreak_ascent

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.max
import kotlin.math.min

/**
 * Pure validation and aggregation utilities for read-only Health Connect imports.
 * Mirrors native/ios/HealthKitReader.swift window and sleep deduplication guarantees.
 */
object HealthConnectWindow {
    val ALLOWED_SCOPES: Set<String> = setOf("workouts", "steps", "distance", "sleep")
    private const val DAY_MS = 86_400_000L
    private const val MAX_RANGE_MS = 30L * DAY_MS
    private const val MAX_LOOKBACK_MS = 31L * DAY_MS
    private val INVALID_ID_CHARS = Regex("[^a-zA-Z0-9_-]")

    fun validateScopes(raw: List<String>): Set<String> {
        require(raw.isNotEmpty()) { "Select at least one health data scope." }
        val scopes = raw.toSet()
        require(ALLOWED_SCOPES.containsAll(scopes)) { "Unsupported health data scope." }
        return scopes
    }

    fun validateWindow(fromMs: Long, throughMs: Long, nowMs: Long) {
        require(throughMs > fromMs) { "Invalid time range." }
        require(throughMs - fromMs <= MAX_RANGE_MS) { "Health queries are limited to 30 days." }
        require(throughMs <= nowMs + 1000L) { "End time cannot be in the future." }
        require(fromMs >= nowMs - MAX_LOOKBACK_MS) { "Start time exceeds 31-day lookback." }
    }

    fun sanitizeExternalId(rawId: String): String {
        val cleaned = INVALID_ID_CHARS.replace(rawId, "-").take(90)
        require(cleaned.isNotEmpty()) { "Missing external workout id." }
        return cleaned
    }

    /**
     * Merges overlapping sleep intervals so multiple wearables never double-count sleep,
     * clips to [fromMs, throughMs], and splits across local calendar midnight boundaries.
     */
    fun splitSleepByLocalDay(
        intervals: List<Pair<Long, Long>>,
        fromMs: Long,
        throughMs: Long,
        zone: ZoneId,
    ): Map<LocalDate, Double> {
        if (intervals.isEmpty() || throughMs <= fromMs) return emptyMap()
        val totals = LinkedHashMap<LocalDate, Double>()
        var covered = fromMs
        for ((rawStart, rawEnd) in intervals.sortedBy { it.first }) {
            var cursor = max(rawStart, covered)
            val end = min(rawEnd, throughMs)
            while (cursor < end) {
                val date = Instant.ofEpochMilli(cursor).atZone(zone).toLocalDate()
                val nextMidnight = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
                if (nextMidnight <= cursor) break
                val sliceEnd = min(end, nextMidnight)
                val minutes = (sliceEnd - cursor) / 60_000.0
                totals[date] = (totals[date] ?: 0.0) + minutes
                cursor = sliceEnd
            }
            covered = max(covered, end)
        }
        return totals
    }
}
