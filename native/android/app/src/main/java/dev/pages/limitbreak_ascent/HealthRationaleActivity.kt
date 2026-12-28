package dev.pages.limitbreak_ascent

import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/**
 * Displays LIMITBREAK's Health Connect privacy explanation when opened from
 * Android Health Connect permission settings.
 */
class HealthRationaleActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        val pad = dp(24)
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(ContextCompat.getColor(context, R.color.obsidian))
            setPadding(pad, pad, pad, pad)
        }

        val title = TextView(this).apply {
            setText(R.string.health_rationale_title)
            setTextColor(ContextCompat.getColor(context, R.color.gold))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            setPadding(0, 0, 0, dp(16))
        }

        val body = TextView(this).apply {
            setText(R.string.health_rationale_body)
            setTextColor(ContextCompat.getColor(context, R.color.ink))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setLineSpacing(dp(4).toFloat(), 1.15f)
            setPadding(0, 0, 0, dp(24))
        }

        val close = Button(this).apply {
            setText(R.string.close_action)
            setTextColor(ContextCompat.getColor(context, R.color.obsidian))
            setBackgroundColor(ContextCompat.getColor(context, R.color.gold))
            gravity = Gravity.CENTER
            setOnClickListener { finish() }
        }

        container.addView(title, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        container.addView(body, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        container.addView(close, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))

        val scroll = ScrollView(this).apply {
            isFillViewport = true
            setBackgroundColor(ContextCompat.getColor(context, R.color.obsidian))
            addView(container, MATCH_PARENT, WRAP_CONTENT)
        }

        ViewCompat.setOnApplyWindowInsetsListener(scroll) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(scroll)
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics,
        ).toInt()
}
