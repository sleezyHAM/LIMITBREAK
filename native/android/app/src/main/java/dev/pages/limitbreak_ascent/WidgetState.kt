package dev.pages.limitbreak_ascent

/**
 * Pure presentation formatter for the LIMITBREAK home-screen AppWidget.
 */
data class WidgetDisplay(
    val headline: String,
    val subline: String,
    val badge: String,
)

object WidgetState {
    fun format(
        name: String,
        level: Int,
        streak: Int,
        dailyFiveDone: Int,
        dailyFiveTotal: Int,
        activeWorkout: String,
    ): WidgetDisplay {
        val safeName = name.trim().ifBlank { "LIMITBREAK" }.take(28)
        val safeLevel = level.coerceAtLeast(1)
        val safeTotal = dailyFiveTotal.coerceIn(1, 20)
        val safeDone = dailyFiveDone.coerceIn(0, safeTotal)
        val safeStreak = streak.coerceAtLeast(0)
        val safeWorkout = activeWorkout.trim().take(40)

        val headline = "$safeName · Lv $safeLevel"
        val subline = if (safeWorkout.isNotEmpty()) {
            "Active workout: $safeWorkout"
        } else {
            val streakPart = if (safeStreak > 0) " · ${safeStreak}d streak" else ""
            "Daily Five $safeDone/$safeTotal$streakPart"
        }
        val badge = if (safeWorkout.isNotEmpty()) "LIVE" else "$safeDone/$safeTotal"
        return WidgetDisplay(headline = headline, subline = subline, badge = badge)
    }
}
