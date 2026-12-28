package dev.pages.limitbreak_ascent

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * Schedules a reliable background workout rest-timer countdown and completion alert
 * without requiring special exact-alarm permissions.
 */
object RestTimerNotifier {
    const val CHANNEL_ONGOING = "limitbreak_rest_ongoing"
    const val CHANNEL_ALERT = "limitbreak_rest_alert"
    const val EXTRA_TITLE = "extra_workout_title"
    private const val NOTIF_ONGOING_ID = 4101
    private const val NOTIF_COMPLETE_ID = 4102
    private const val ALARM_REQUEST_CODE = 4103
    private const val MAX_REST_MS = 24L * 3_600_000L
    private const val PREFS = "limitbreak_rest_prefs"
    private const val KEY_END = "rest_end_ms"
    private const val KEY_TITLE = "rest_title"

    fun ensureChannels(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val ongoing = NotificationChannel(
            CHANNEL_ONGOING,
            context.getString(R.string.rest_channel_ongoing),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            setSound(null, null)
            enableVibration(false)
        }
        val alert = NotificationChannel(
            CHANNEL_ALERT,
            context.getString(R.string.rest_channel_alert),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            enableVibration(true)
        }
        manager.createNotificationChannel(ongoing)
        manager.createNotificationChannel(alert)
    }

    fun hasNotificationPermission(context: Context): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }

    fun schedule(context: Context, endAtMs: Long, title: String) {
        val now = System.currentTimeMillis()
        if (endAtMs <= now + 500L || endAtMs > now + MAX_REST_MS) {
            cancel(context)
            return
        }
        ensureChannels(context)
        val safeTitle = title.trim().ifBlank { context.getString(R.string.app_name) }.take(80)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_END, endAtMs)
            .putString(KEY_TITLE, safeTitle)
            .apply()
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pending = alarmPendingIntent(context, safeTitle)
        alarmManager.cancel(pending)
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAtMs, pending)

        if (hasNotificationPermission(context)) {
            val openApp = launchPendingIntent(context)
            val ongoingNotif = NotificationCompat.Builder(context, CHANNEL_ONGOING)
                .setSmallIcon(R.drawable.ic_stat_limitbreak)
                .setContentTitle(safeTitle)
                .setContentText(context.getString(R.string.rest_in_progress))
                .setWhen(endAtMs)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setOngoing(true)
                .setSilent(true)
                .setContentIntent(openApp)
                .build()
            try {
                NotificationManagerCompat.from(context).notify(NOTIF_ONGOING_ID, ongoingNotif)
            } catch (_: SecurityException) {
                // Notification permission revoked concurrently.
            }
        }
    }

    fun cancel(context: Context) {
        clearPersisted(context)
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        alarmManager.cancel(alarmPendingIntent(context, ""))
        val nm = NotificationManagerCompat.from(context)
        nm.cancel(NOTIF_ONGOING_ID)
        nm.cancel(NOTIF_COMPLETE_ID)
    }

    fun rescheduleIfPending(context: Context) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val endAtMs = prefs.getLong(KEY_END, 0L)
        val title = prefs.getString(KEY_TITLE, "") ?: ""
        if (endAtMs > System.currentTimeMillis() + 500L) {
            schedule(context, endAtMs, title)
        } else if (endAtMs > 0L) {
            clearPersisted(context)
        }
    }

    fun showComplete(context: Context, title: String) {
        clearPersisted(context)
        ensureChannels(context)
        val nm = NotificationManagerCompat.from(context)
        nm.cancel(NOTIF_ONGOING_ID)
        if (!hasNotificationPermission(context)) return
        val safeTitle = title.trim().ifBlank { context.getString(R.string.app_name) }.take(80)
        val notif = NotificationCompat.Builder(context, CHANNEL_ALERT)
            .setSmallIcon(R.drawable.ic_stat_limitbreak)
            .setContentTitle(context.getString(R.string.rest_complete_title))
            .setContentText(safeTitle)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setAutoCancel(true)
            .setContentIntent(launchPendingIntent(context))
            .build()
        try {
            nm.notify(NOTIF_COMPLETE_ID, notif)
        } catch (_: SecurityException) {
            // Permission revoked.
        }
    }

    private fun clearPersisted(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_END)
            .remove(KEY_TITLE)
            .apply()
    }

    private fun alarmPendingIntent(context: Context, title: String): PendingIntent {
        val intent = Intent(context, RestTimerReceiver::class.java).apply {
            putExtra(EXTRA_TITLE, title)
        }
        return PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun launchPendingIntent(context: Context): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        return PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
