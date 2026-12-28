package dev.pages.limitbreak_ascent

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Restores any still-active workout rest timer alarm and refreshes the home-screen widget
 * after device reboot or app update.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (
            action == Intent.ACTION_BOOT_COMPLETED ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            val appCtx = context.applicationContext
            RestTimerNotifier.rescheduleIfPending(appCtx)
            LimitbreakWidgetProvider.refreshAll(appCtx)
        }
    }
}
