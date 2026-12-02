package expo.modules.kidmodevice

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Full-screen "this app is blocked" page. Built in code so it needs no layout resources. */
class BlockActivity : Activity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    render(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    render(intent)
  }

  private fun render(intent: Intent) {
    val appLabel = intent.getStringExtra(EXTRA_LABEL) ?: "This app"
    val (emoji, title, message) = when (intent.getStringExtra(EXTRA_REASON)) {
      "bedtime" -> Triple("🌙", "It's bedtime", "$appLabel is paused until bedtime ends. Calls still work.")
      "app_limit" -> Triple("⏱", "Time's up for $appLabel", "You've used today's time for this app. It unlocks tomorrow.")
      "total_limit" -> Triple("⏱", "Screen time is over", "You've reached today's screen time. Apps unlock tomorrow.")
      else -> Triple("🚫", "$appLabel is blocked", "Your parent has blocked this app. Talk to them if you think it's a mistake.")
    }

    val dp = { v: Int -> TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt() }

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(32), dp(32), dp(32), dp(32))
      setBackgroundColor(Color.parseColor("#EEF2FF"))
    }
    fun text(s: String, size: Float, color: String, bold: Boolean = false) = TextView(this).apply {
      text = s
      textSize = size
      gravity = Gravity.CENTER
      setTextColor(Color.parseColor(color))
      if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
      setPadding(0, dp(8), 0, dp(8))
    }
    root.addView(text(emoji, 64f, "#111827"))
    root.addView(text(title, 24f, "#111827", bold = true))
    root.addView(text(message, 16f, "#4B5563"))
    root.addView(Button(this).apply {
      text = "OK"
      setTextColor(Color.WHITE)
      background = GradientDrawable().apply { setColor(Color.parseColor("#4F46E5")); cornerRadius = dp(12).toFloat() }
      setOnClickListener { goHome() }
      layoutParams = LinearLayout.LayoutParams(dp(200), dp(52)).apply { topMargin = dp(24) }
    })
    setContentView(root)
  }

  private fun goHome() {
    startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    finish()
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() = goHome()

  companion object {
    private const val EXTRA_LABEL = "label"
    private const val EXTRA_REASON = "reason"

    fun show(context: Context, appLabel: String, reason: String) {
      context.startActivity(
        Intent(context, BlockActivity::class.java)
          .putExtra(EXTRA_LABEL, appLabel)
          .putExtra(EXTRA_REASON, reason)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
      )
    }
  }
}
