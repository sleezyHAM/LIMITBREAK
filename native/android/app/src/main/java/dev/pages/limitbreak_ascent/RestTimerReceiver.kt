package dev.pages.limitbreak_ascent

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class RestTimerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val title = intent.getStringExtra(RestTimerNotifier.EXTRA_TITLE).orEmpty()
        RestTimerNotifier.showComplete(context.applicationContext, title)
    }
}
