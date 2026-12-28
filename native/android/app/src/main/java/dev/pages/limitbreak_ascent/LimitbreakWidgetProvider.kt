package dev.pages.limitbreak_ascent

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/**
 * Compact dark-obsidian Android home-screen widget displaying character level,
 * Daily Five progress, workout streak, or active session status.
 */
class LimitbreakWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        for (id in appWidgetIds) {
            updateWidget(context, appWidgetManager, id)
        }
    }

    companion object {
        private const val PREFS = "limitbreak_widget_prefs"
        private const val KEY_NAME = "name"
        private const val KEY_LEVEL = "level"
        private const val KEY_STREAK = "streak"
        private const val KEY_D5_DONE = "d5_done"
        private const val KEY_D5_TOTAL = "d5_total"
        private const val KEY_WORKOUT = "workout"

        fun saveAndRefresh(
            context: Context,
            name: String,
            level: Int,
            streak: Int,
            dailyFiveDone: Int,
            dailyFiveTotal: Int,
            activeWorkout: String,
        ) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_NAME, name.take(40))
                .putInt(KEY_LEVEL, level.coerceAtLeast(1))
                .putInt(KEY_STREAK, streak.coerceAtLeast(0))
                .putInt(KEY_D5_DONE, dailyFiveDone.coerceAtLeast(0))
                .putInt(KEY_D5_TOTAL, dailyFiveTotal.coerceIn(1, 20))
                .putString(KEY_WORKOUT, activeWorkout.take(60))
                .apply()
            refreshAll(context)
        }

        fun refreshAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, LimitbreakWidgetProvider::class.java),
            )
            for (id in ids) {
                updateWidget(context, manager, id)
            }
        }

        private fun updateWidget(
            context: Context,
            manager: AppWidgetManager,
            widgetId: Int,
        ) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val display = WidgetState.format(
                name = prefs.getString(KEY_NAME, "") ?: "",
                level = prefs.getInt(KEY_LEVEL, 1),
                streak = prefs.getInt(KEY_STREAK, 0),
                dailyFiveDone = prefs.getInt(KEY_D5_DONE, 0),
                dailyFiveTotal = prefs.getInt(KEY_D5_TOTAL, 5),
                activeWorkout = prefs.getString(KEY_WORKOUT, "") ?: "",
            )

            val launch = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pending = PendingIntent.getActivity(
                context,
                widgetId,
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

            val views = RemoteViews(context.packageName, R.layout.widget_limitbreak).apply {
                setTextViewText(R.id.widget_title, display.headline)
                setTextViewText(R.id.widget_subtitle, display.subline)
                setTextViewText(R.id.widget_badge, display.badge)
                setOnClickPendingIntent(R.id.widget_root, pending)
            }
            manager.updateAppWidget(widgetId, views)
        }
    }
}
