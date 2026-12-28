package dev.pages.limitbreak_ascent

import java.time.LocalDate
import java.time.ZoneOffset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class HealthConnectWindowTest {
    @Test
    fun validatesScopesAndRejectsUnknownOrEmpty() {
        val valid = HealthConnectWindow.validateScopes(listOf("workouts", "steps", "sleep"))
        assertEquals(setOf("workouts", "steps", "sleep"), valid)

        assertThrows(IllegalArgumentException::class.java) {
            HealthConnectWindow.validateScopes(emptyList())
        }
        assertThrows(IllegalArgumentException::class.java) {
            HealthConnectWindow.validateScopes(listOf("workouts", "heart_rate"))
        }
    }

    @Test
    fun enforcesThirtyDayRangeAndLookbackBounds() {
        val day = 86_400_000L
        val now = 1_750_000_000_000L

        HealthConnectWindow.validateWindow(now - 30L * day, now, now)

        assertThrows(IllegalArgumentException::class.java) {
            HealthConnectWindow.validateWindow(now, now, now)
        }
        assertThrows(IllegalArgumentException::class.java) {
            HealthConnectWindow.validateWindow(now - 31L * day, now, now)
        }
        assertThrows(IllegalArgumentException::class.java) {
            HealthConnectWindow.validateWindow(now - 5L * day, now + 5_000L, now)
        }
        assertThrows(IllegalArgumentException::class.java) {
            HealthConnectWindow.validateWindow(now - 32L * day, now - 10L * day, now)
        }
    }

    @Test
    fun sanitizesExternalIds() {
        assertEquals(
            "hc-record_123-abc",
            HealthConnectWindow.sanitizeExternalId("hc:record_123/abc"),
        )
        assertEquals(90, HealthConnectWindow.sanitizeExternalId("x".repeat(120)).length)
        assertThrows(IllegalArgumentException::class.java) {
            HealthConnectWindow.sanitizeExternalId("")
        }
    }

    @Test
    fun mergesOverlappingSleepAndSplitsAcrossMidnight() {
        val zone = ZoneOffset.UTC
        val day1Start = LocalDate.of(2026, 3, 10).atStartOfDay(zone).toInstant().toEpochMilli()
        val from = day1Start
        val through = LocalDate.of(2026, 3, 12).atStartOfDay(zone).toInstant().toEpochMilli()

        // 23:00 on Mar 10 to 07:00 on Mar 11 (8h total: 60 min on Mar 10, 420 min on Mar 11)
        val mainSleep = (day1Start + 23L * 3_600_000L) to (day1Start + 31L * 3_600_000L)
        // Overlapping wearable segment from 00:30 to 07:30 on Mar 11 adds only 30 extra minutes
        val overlapWearable = (day1Start + 24L * 3_600_000L + 1_800_000L) to (day1Start + 31L * 3_600_000L + 1_800_000L)

        val split = HealthConnectWindow.splitSleepByLocalDay(
            listOf(overlapWearable, mainSleep),
            from,
            through,
            zone,
        )

        assertEquals(60.0, split[LocalDate.of(2026, 3, 10)] ?: -1.0, 0.01)
        assertEquals(450.0, split[LocalDate.of(2026, 3, 11)] ?: -1.0, 0.01)
    }
}
