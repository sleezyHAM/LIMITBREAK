package dev.pages.limitbreak_ascent

import org.junit.Assert.assertEquals
import org.junit.Test

class WidgetStateTest {
    @Test
    fun formatsIdleCharacterWithStreakAndDailyFive() {
        val display = WidgetState.format(
            name = "Vanguard",
            level = 14,
            streak = 6,
            dailyFiveDone = 3,
            dailyFiveTotal = 5,
            activeWorkout = "",
        )
        assertEquals("Vanguard · Lv 14", display.headline)
        assertEquals("Daily Five 3/5 · 6d streak", display.subline)
        assertEquals("3/5", display.badge)
    }

    @Test
    fun prioritizesActiveWorkoutAndClampsBounds() {
        val display = WidgetState.format(
            name = "",
            level = 0,
            streak = -2,
            dailyFiveDone = 99,
            dailyFiveTotal = 5,
            activeWorkout = "Upper Strength",
        )
        assertEquals("LIMITBREAK · Lv 1", display.headline)
        assertEquals("Active workout: Upper Strength", display.subline)
        assertEquals("LIVE", display.badge)
    }
}
