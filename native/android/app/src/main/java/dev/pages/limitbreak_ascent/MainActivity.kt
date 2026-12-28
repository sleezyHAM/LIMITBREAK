package dev.pages.limitbreak_ascent

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Base64
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.GeolocationPermissions
import android.webkit.JsResult
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.File
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/**
 * Dedicated standalone offline host for LIMITBREAK on Android.
 * Serves the bundled Vite build from APK assets on the trusted origin with private app storage,
 * native Storage Access Framework backups, share sheets, haptics, optional biometric lock,
 * read-only Health Connect integration, and validated #guild= deep links.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var rootLayout: FrameLayout
    private lateinit var webView: WebView
    private lateinit var lockOverlay: LinearLayout
    private lateinit var assetHandler: BundledAssetHandler
    private lateinit var biometricGate: BiometricGate
    private lateinit var healthReader: HealthConnectReader

    private var unlocked = false
    private var externalFlowActive = false
    private var promptInFlight = false

    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    private data class PendingSave(
        val bytes: ByteArray,
        val onDone: ((Boolean, String?) -> Unit)? = null,
    )

    private var pendingSave: PendingSave? = null
    private var pendingShareDone: (() -> Unit)? = null
    private var pendingHealthRequest: Pair<Set<String>, () -> Unit>? = null
    private var pendingHealthWriteDone: ((Boolean) -> Unit)? = null
    private var pendingRestSchedule: Pair<Long, String>? = null
    private var askedNotificationPermission = false

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            externalFlowActive = false
            val callback = pendingFileCallback
            pendingFileCallback = null
            if (callback == null) return@registerForActivityResult
            val uris = extractUris(result.resultCode, result.data)
            callback.onReceiveValue(uris)
        }

    private val saveDocumentLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            externalFlowActive = false
            val save = pendingSave
            pendingSave = null
            if (save == null) return@registerForActivityResult
            val uri = if (result.resultCode == RESULT_OK) result.data?.data else null
            if (uri == null) {
                save.onDone?.invoke(false, null)
                return@registerForActivityResult
            }
            lifecycleScope.launch(Dispatchers.IO) {
                try {
                    contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(save.bytes)
                        out.flush()
                    } ?: throw IllegalStateException("Could not open destination file.")
                    withContext(Dispatchers.Main) {
                        save.onDone?.invoke(true, null)
                    }
                } catch (err: Exception) {
                    withContext(Dispatchers.Main) {
                        save.onDone?.invoke(false, err.message ?: "Could not save file.")
                    }
                }
            }
        }

    private val shareLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            externalFlowActive = false
            val done = pendingShareDone
            pendingShareDone = null
            done?.invoke()
        }

    private val locationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            externalFlowActive = false
            val origin = pendingGeoOrigin
            val callback = pendingGeoCallback
            pendingGeoOrigin = null
            pendingGeoCallback = null
            if (origin != null && callback != null) {
                callback.invoke(origin, granted, false)
            }
        }

    private val healthPermissionLauncher =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) {
            externalFlowActive = false
            val req = pendingHealthRequest
            pendingHealthRequest = null
            if (req != null) {
                healthReader.markReviewed(req.first)
                req.second.invoke()
            }
        }

    private val healthWritePermissionLauncher =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            externalFlowActive = false
            val done = pendingHealthWriteDone
            pendingHealthWriteDone = null
            done?.invoke(healthReader.writeExercisePermission() in granted)
        }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            externalFlowActive = false
            val scheduled = pendingRestSchedule
            pendingRestSchedule = null
            if (granted && scheduled != null && scheduled.first > System.currentTimeMillis() + 500L) {
                RestTimerNotifier.schedule(applicationContext, scheduled.first, scheduled.second)
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        WebView.setWebContentsDebuggingEnabled(isDebuggable)

        assetHandler = BundledAssetHandler(applicationContext)
        biometricGate = BiometricGate(applicationContext)
        healthReader = HealthConnectReader(applicationContext)

        rootLayout = FrameLayout(this).apply {
            setBackgroundColor(ContextCompat.getColor(context, R.color.obsidian))
        }

        webView = WebView(this).apply {
            setBackgroundColor(ContextCompat.getColor(context, R.color.obsidian))
            overScrollMode = View.OVER_SCROLL_NEVER
        }

        configureWebView(webView)
        lockOverlay = buildLockOverlay()

        rootLayout.addView(webView, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        rootLayout.addView(lockOverlay, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        ViewCompat.setOnApplyWindowInsetsListener(rootLayout) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime(),
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(rootLayout)

        if (biometricGate.shouldLock()) {
            unlocked = false
            lockOverlay.visibility = View.VISIBLE
        } else {
            unlocked = true
            lockOverlay.visibility = View.GONE
        }

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (lockOverlay.visibility == View.VISIBLE) {
                        moveTaskToBack(true)
                        return
                    }
                    webView.evaluateJavascript(
                        "(function(){ return typeof window.__limitbreakAndroidBack === 'function' ? !!window.__limitbreakAndroidBack() : false; })()",
                    ) { raw ->
                        if (raw?.trim() != "true") {
                            moveTaskToBack(true)
                        }
                    }
                }
            },
        )

        val launchRoot = getString(R.string.launch_url)
        val destination = GuildLink.destination(launchRoot, intent?.dataString)
        webView.loadUrl(destination)
    }

    override fun onResume() {
        super.onResume()
        externalFlowActive = false
        webView.onResume()
        if (biometricGate.shouldLock() && !unlocked && !promptInFlight) {
            lockOverlay.visibility = View.VISIBLE
            requestUnlock()
        }
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onStop() {
        super.onStop()
        if (!externalFlowActive && !promptInFlight && !isChangingConfigurations && biometricGate.shouldLock()) {
            unlocked = false
            lockOverlay.visibility = View.VISIBLE
        }
    }

    override fun onDestroy() {
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = null
        rootLayout.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val launchRoot = getString(R.string.launch_url)
        val fragment = GuildLink.extractFragment(launchRoot, intent.dataString) ?: return
        webView.evaluateJavascript("window.location.hash = ${JSONObject.quote(fragment)};", null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(view: WebView) {
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = true
            setSupportMultipleWindows(false)
            setGeolocationEnabled(true)
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
        }

        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest,
            ): WebResourceResponse? = assetHandler.intercept(request)

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest,
            ): Boolean {
                val uri = request.url ?: return true
                if (uri.scheme == "https" && uri.host == BundledAssetHandler.TRUSTED_HOST) {
                    return false
                }
                if (uri.scheme == "https" || uri.scheme == "mailto") {
                    openExternalUri(uri)
                }
                return true
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: RenderProcessGoneDetail,
            ): Boolean {
                // Gracefully recover from Android WebView renderer OOM/crash without force-closing;
                // all workouts and saves live in IndexedDB so reloading resumes seamlessly.
                if (view == webView) {
                    rootLayout.removeView(view)
                    view.destroy()
                    val fresh = WebView(this@MainActivity).apply {
                        setBackgroundColor(ContextCompat.getColor(context, R.color.obsidian))
                        overScrollMode = View.OVER_SCROLL_NEVER
                    }
                    configureWebView(fresh)
                    webView = fresh
                    rootLayout.addView(fresh, 0, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
                    fresh.loadUrl(getString(R.string.launch_url))
                }
                return true
            }
        }

        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams,
            ): Boolean {
                pendingFileCallback?.onReceiveValue(null)
                pendingFileCallback = filePathCallback
                val accept = fileChooserParams.acceptTypes
                    .mapNotNull { it?.trim()?.takeIf { s -> s.isNotEmpty() } }
                val mediaOnly = accept.isNotEmpty() && accept.all {
                    it.startsWith("image/") || it.startsWith("audio/") || it.startsWith("video/")
                }
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    // Use "*/*" for document/data types (.json, .csv, .gpx, .gguf) so Android OEM
                    // file pickers never grey out backups or workout exports tagged octet-stream.
                    type = if (mediaOnly && accept.size == 1) accept.first() else "*/*"
                    if (mediaOnly && accept.size > 1) {
                        putExtra(Intent.EXTRA_MIME_TYPES, accept.toTypedArray())
                    }
                    if (fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }
                return try {
                    externalFlowActive = true
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    externalFlowActive = false
                    pendingFileCallback = null
                    false
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String,
                callback: GeolocationPermissions.Callback,
            ) {
                if (origin.trimEnd('/') != BundledAssetHandler.TRUSTED_ORIGIN) {
                    callback.invoke(origin, false, false)
                    return
                }
                val granted = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                ) == PackageManager.PERMISSION_GRANTED
                if (granted) {
                    callback.invoke(origin, true, false)
                    return
                }
                pendingGeoOrigin = origin
                pendingGeoCallback = callback
                externalFlowActive = true
                locationPermissionLauncher.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
            }

            override fun onJsAlert(
                view: WebView,
                url: String,
                message: String,
                result: JsResult,
            ): Boolean {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle(R.string.app_name)
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                    .setOnCancelListener { result.cancel() }
                    .show()
                return true
            }

            override fun onJsConfirm(
                view: WebView,
                url: String,
                message: String,
                result: JsResult,
            ): Boolean {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle(R.string.app_name)
                    .setMessage(message)
                    .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                    .setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
                    .setOnCancelListener { result.cancel() }
                    .show()
                return true
            }
        }

        view.setDownloadListener { url, _, contentDisposition, mimeType, _ ->
            if (!url.startsWith("data:")) return@setDownloadListener
            val decoded = decodeDataUrl(url) ?: return@setDownloadListener
            val safeName = sanitizeFilename(
                URLUtil.guessFileName(url, contentDisposition, mimeType),
                "limitbreak-attachment",
            )
            launchSaveDocument(safeName, decoded.second.ifBlank { mimeType ?: "*/*" }, decoded.first, null)
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                view,
                "limitbreakNative",
                setOf(BundledAssetHandler.TRUSTED_ORIGIN),
            ) { _, message, sourceOrigin, isMainFrame, replyProxy ->
                if (!isMainFrame || sourceOrigin.toString() != BundledAssetHandler.TRUSTED_ORIGIN) {
                    return@addWebMessageListener
                }
                val raw = message.data ?: return@addWebMessageListener
                handleBridgeMessage(raw, replyProxy)
            }
        }
    }

    private fun handleBridgeMessage(raw: String, replyProxy: JavaScriptReplyProxy) {
        val envelope = try {
            JSONObject(raw)
        } catch (_: Exception) {
            return
        }
        val id = envelope.optString("id")
        val method = envelope.optString("method")
        val payload = envelope.optJSONObject("payload") ?: JSONObject()
        if (id.isBlank() || method.isBlank()) return

        when (method) {
            "ping" -> replyOk(
                replyProxy,
                id,
                JSONObject()
                    .put("platform", "android")
                    .put("version", "2.0.0"),
            )

            "haptic" -> {
                performHaptic(payload.optString("pattern", "light"))
                replyOk(replyProxy, id, true)
            }

            "saveFile" -> {
                val name = sanitizeFilename(payload.optString("name"), "limitbreak-backup.json")
                val mime = payload.optString("mime", "application/json").ifBlank { "application/json" }
                val bytes = payload.optString("content").toByteArray(StandardCharsets.UTF_8)
                launchSaveDocument(name, mime, bytes) { saved, err ->
                    if (err != null) replyErr(replyProxy, id, err)
                    else replyOk(replyProxy, id, JSONObject().put("saved", saved))
                }
            }

            "shareFile" -> {
                val name = sanitizeFilename(payload.optString("name"), "limitbreak-backup.json")
                val mime = payload.optString("mime", "application/json").ifBlank { "application/json" }
                val bytes = payload.optString("content").toByteArray(StandardCharsets.UTF_8)
                shareBackupFile(name, mime, bytes, id, replyProxy)
            }

            "shareText" -> {
                val title = payload.optString("title", getString(R.string.app_name))
                val text = payload.optString("text", "")
                val url = payload.optString("url", "")
                val body = when {
                    text.isNotBlank() && url.isNotBlank() && !text.contains(url) -> "$text\n$url"
                    text.isNotBlank() -> text
                    else -> url
                }
                if (body.isBlank()) {
                    replyErr(replyProxy, id, "Nothing to share.")
                    return
                }
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, body)
                }
                pendingShareDone = {
                    replyOk(replyProxy, id, JSONObject().put("shared", true))
                }
                try {
                    externalFlowActive = true
                    shareLauncher.launch(Intent.createChooser(sendIntent, title))
                } catch (_: Exception) {
                    externalFlowActive = false
                    pendingShareDone = null
                    replyErr(replyProxy, id, "Could not open Android share sheet.")
                }
            }

            "biometric.status" -> {
                val available = biometricGate.isAvailable()
                replyOk(
                    replyProxy,
                    id,
                    JSONObject()
                        .put("available", available)
                        .put("enabled", available && biometricGate.isEnabled()),
                )
            }

            "biometric.set" -> {
                val target = payload.optBoolean("enabled", false)
                if (!biometricGate.isAvailable()) {
                    replyErr(
                        replyProxy,
                        id,
                        "Set up a device screen lock or biometrics in Android Settings first.",
                    )
                    return
                }
                promptInFlight = true
                biometricGate.authenticate(
                    activity = this,
                    title = getString(R.string.unlock_title),
                    subtitle = if (target) {
                        "Confirm to require biometrics when opening LIMITBREAK."
                    } else {
                        "Confirm to turn off biometric lock."
                    },
                    onSuccess = {
                        promptInFlight = false
                        biometricGate.setEnabled(target)
                        unlocked = true
                        lockOverlay.visibility = View.GONE
                        replyOk(
                            replyProxy,
                            id,
                            JSONObject()
                                .put("available", true)
                                .put("enabled", target),
                        )
                    },
                    onError = { err ->
                        promptInFlight = false
                        replyErr(replyProxy, id, err)
                    },
                )
            }

            "health.available" -> replyOk(replyProxy, id, healthReader.isAvailable())

            "health.requestRead" -> {
                if (pendingHealthRequest != null) {
                    replyErr(replyProxy, id, "Another Health Connect permission dialog is open.")
                    return
                }
                val scopes = jsonStringList(payload.optJSONArray("scopes"))
                lifecycleScope.launch {
                    try {
                        val (validated, missing) = withContext(Dispatchers.IO) {
                            healthReader.missingPermissions(scopes)
                        }
                        if (missing.isEmpty()) {
                            healthReader.markReviewed(validated)
                            replyOk(replyProxy, id, true)
                        } else {
                            pendingHealthRequest = validated to {
                                replyOk(replyProxy, id, true)
                            }
                            externalFlowActive = true
                            healthPermissionLauncher.launch(missing)
                        }
                    } catch (err: Exception) {
                        externalFlowActive = false
                        pendingHealthRequest = null
                        healthReader.clearReviewed()
                        replyErr(replyProxy, id, err.message ?: "Health Connect is unavailable.")
                    }
                }
            }

            "health.read" -> {
                val scopes = jsonStringList(payload.optJSONArray("scopes"))
                val fromMs = payload.optLong("from", -1L)
                val throughMs = payload.optLong("through", -1L)
                lifecycleScope.launch {
                    try {
                        val batch = withContext(Dispatchers.IO) {
                            healthReader.read(scopes, fromMs, throughMs)
                        }
                        replyOk(replyProxy, id, batch)
                    } catch (err: Exception) {
                        replyErr(replyProxy, id, err.message ?: "Could not read Health Connect.")
                    }
                }
            }

            "health.requestWrite" -> {
                if (pendingHealthWriteDone != null) {
                    replyErr(replyProxy, id, "Another Health Connect permission dialog is open.")
                    return
                }
                lifecycleScope.launch {
                    try {
                        if (!healthReader.isAvailable()) {
                            replyOk(replyProxy, id, false)
                            return@launch
                        }
                        val already = withContext(Dispatchers.IO) {
                            healthReader.hasWritePermission()
                        }
                        if (already) {
                            replyOk(replyProxy, id, true)
                        } else {
                            pendingHealthWriteDone = { granted ->
                                replyOk(replyProxy, id, granted)
                            }
                            externalFlowActive = true
                            healthWritePermissionLauncher.launch(
                                setOf(healthReader.writeExercisePermission()),
                            )
                        }
                    } catch (err: Exception) {
                        externalFlowActive = false
                        pendingHealthWriteDone = null
                        replyErr(
                            replyProxy,
                            id,
                            err.message ?: "Could not request Health Connect write permission.",
                        )
                    }
                }
            }

            "health.writeWorkout" -> {
                val wid = payload.optString("id")
                val name = payload.optString("name", "LIMITBREAK workout")
                val goal = payload.optString("goal", "Strength")
                val started = payload.optLong("started", -1L)
                val ended = payload.optLong("ended", -1L)
                lifecycleScope.launch {
                    try {
                        val written = withContext(Dispatchers.IO) {
                            healthReader.writeWorkout(wid, name, goal, started, ended)
                        }
                        replyOk(replyProxy, id, JSONObject().put("written", written))
                    } catch (err: Exception) {
                        replyErr(replyProxy, id, err.message ?: "Could not save workout to Health Connect.")
                    }
                }
            }

            "keepScreenOn" -> {
                val enabled = payload.optBoolean("enabled", false)
                runOnUiThread {
                    if (enabled) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
                replyOk(replyProxy, id, enabled)
            }

            "restTimer.schedule" -> {
                val endAtMs = payload.optLong("endAtMs", 0L)
                val title = payload.optString("title", getString(R.string.app_name))
                if (
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    !RestTimerNotifier.hasNotificationPermission(this) &&
                    !askedNotificationPermission
                ) {
                    askedNotificationPermission = true
                    pendingRestSchedule = endAtMs to title
                    externalFlowActive = true
                    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
                RestTimerNotifier.schedule(applicationContext, endAtMs, title)
                replyOk(replyProxy, id, true)
            }

            "restTimer.cancel" -> {
                pendingRestSchedule = null
                RestTimerNotifier.cancel(applicationContext)
                replyOk(replyProxy, id, true)
            }

            "restChime" -> {
                lifecycleScope.launch(Dispatchers.IO) {
                    AudioChime.play(applicationContext)
                }
                replyOk(replyProxy, id, true)
            }

            "widget.update" -> {
                LimitbreakWidgetProvider.saveAndRefresh(
                    context = applicationContext,
                    name = payload.optString("name", ""),
                    level = payload.optInt("level", 1),
                    streak = payload.optInt("streak", 0),
                    dailyFiveDone = payload.optInt("dailyFiveDone", 0),
                    dailyFiveTotal = payload.optInt("dailyFiveTotal", 5),
                    activeWorkout = payload.optString("activeWorkout", ""),
                )
                replyOk(replyProxy, id, true)
            }

            else -> replyErr(replyProxy, id, "Unsupported native action: $method")
        }
    }

    private fun shareBackupFile(
        name: String,
        mime: String,
        bytes: ByteArray,
        id: String,
        replyProxy: JavaScriptReplyProxy,
    ) {
        lifecycleScope.launch(Dispatchers.IO) {
            try {
                val exportDir = File(cacheDir, "exports").apply { mkdirs() }
                exportDir.listFiles()?.forEach { it.delete() }
                val file = File(exportDir, name)
                file.writeBytes(bytes)
                val uri = FileProvider.getUriForFile(
                    this@MainActivity,
                    "$packageName.fileprovider",
                    file,
                )
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = mime
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, name)
                    clipData = ClipData.newRawUri(name, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                withContext(Dispatchers.Main) {
                    pendingShareDone = {
                        replyOk(replyProxy, id, JSONObject().put("shared", true))
                    }
                    externalFlowActive = true
                    shareLauncher.launch(Intent.createChooser(sendIntent, name))
                }
            } catch (err: Exception) {
                withContext(Dispatchers.Main) {
                    externalFlowActive = false
                    pendingShareDone = null
                    replyErr(replyProxy, id, err.message ?: "Could not share backup file.")
                }
            }
        }
    }

    private fun launchSaveDocument(
        name: String,
        mime: String,
        bytes: ByteArray,
        onDone: ((Boolean, String?) -> Unit)?,
    ) {
        if (pendingSave != null) {
            onDone?.invoke(false, "Another file save is already open.")
            return
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mime
            putExtra(Intent.EXTRA_TITLE, name)
        }
        pendingSave = PendingSave(bytes, onDone)
        try {
            externalFlowActive = true
            saveDocumentLauncher.launch(intent)
        } catch (_: Exception) {
            externalFlowActive = false
            pendingSave = null
            onDone?.invoke(false, "Could not open Android file saver.")
        }
    }

    private fun performHaptic(pattern: String) {
        val vibrator: Vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            manager.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
        if (!vibrator.hasVibrator()) return
        val effect = when (pattern) {
            "levelUp" -> VibrationEffect.createWaveform(longArrayOf(0, 32, 40, 50, 40, 65), -1)
            "complete" -> VibrationEffect.createWaveform(longArrayOf(0, 22, 35, 38), -1)
            else -> VibrationEffect.createOneShot(18L, VibrationEffect.DEFAULT_AMPLITUDE)
        }
        vibrator.vibrate(effect)
    }

    private fun buildLockOverlay(): LinearLayout {
        val overlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            isClickable = true
            isFocusable = true
            setBackgroundColor(ContextCompat.getColor(context, R.color.obsidian))
            val pad = dp(32)
            setPadding(pad, pad, pad, pad)
        }

        val title = TextView(this).apply {
            setText(R.string.app_name)
            setTextColor(ContextCompat.getColor(context, R.color.gold))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(10))
        }

        val subtitle = TextView(this).apply {
            setText(R.string.unlock_subtitle)
            setTextColor(ContextCompat.getColor(context, R.color.muted))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(24))
        }

        val unlockBtn = Button(this).apply {
            setText(R.string.unlock_action)
            setTextColor(ContextCompat.getColor(context, R.color.obsidian))
            setBackgroundColor(ContextCompat.getColor(context, R.color.gold))
            setPadding(dp(28), dp(12), dp(28), dp(12))
            setOnClickListener { requestUnlock() }
        }

        overlay.addView(title, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        overlay.addView(subtitle, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        overlay.addView(unlockBtn, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        return overlay
    }

    private fun requestUnlock() {
        if (promptInFlight || !biometricGate.shouldLock()) {
            if (!biometricGate.shouldLock()) {
                unlocked = true
                lockOverlay.visibility = View.GONE
            }
            return
        }
        promptInFlight = true
        biometricGate.authenticate(
            activity = this,
            title = getString(R.string.unlock_title),
            subtitle = getString(R.string.unlock_subtitle),
            onSuccess = {
                promptInFlight = false
                unlocked = true
                lockOverlay.visibility = View.GONE
            },
            onError = {
                promptInFlight = false
                lockOverlay.visibility = View.VISIBLE
            },
        )
    }

    private fun openExternalUri(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
            // No browser or handler installed for this URI.
        }
    }

    private fun replyOk(replyProxy: JavaScriptReplyProxy, id: String, value: Any) {
        val payload = JSONObject()
            .put("id", id)
            .put("ok", true)
            .put("result", value)
            .toString()
        runOnUiThread {
            try {
                replyProxy.postMessage(payload)
            } catch (_: Throwable) {
                // Ignore if page navigated away before reply arrived.
            }
        }
    }

    private fun replyErr(replyProxy: JavaScriptReplyProxy, id: String, error: String) {
        val payload = JSONObject()
            .put("id", id)
            .put("ok", false)
            .put("error", error)
            .toString()
        runOnUiThread {
            try {
                replyProxy.postMessage(payload)
            } catch (_: Throwable) {
                // Ignore if page navigated away before reply arrived.
            }
        }
    }

    private fun jsonStringList(array: JSONArray?): List<String> {
        if (array == null) return emptyList()
        val list = ArrayList<String>(array.length())
        for (i in 0 until array.length()) {
            val value = array.optString(i)
            if (value.isNotEmpty()) list.add(value)
        }
        return list
    }

    private fun extractUris(resultCode: Int, data: Intent?): Array<Uri>? {
        if (resultCode != RESULT_OK || data == null) return null
        val clip = data.clipData
        if (clip != null && clip.itemCount > 0) {
            val uris = ArrayList<Uri>(clip.itemCount)
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i).uri?.let(uris::add)
            }
            if (uris.isNotEmpty()) return uris.toTypedArray()
        }
        val single = data.data ?: return null
        return arrayOf(single)
    }

    private fun decodeDataUrl(url: String): Pair<ByteArray, String>? {
        val comma = url.indexOf(',')
        if (comma < 5) return null
        val header = url.substring(5, comma)
        val payload = url.substring(comma + 1)
        val isBase64 = header.endsWith(";base64", ignoreCase = true)
        val mime = header.substringBefore(';').ifBlank { "application/octet-stream" }
        return try {
            val bytes = if (isBase64) {
                Base64.decode(payload, Base64.DEFAULT)
            } else {
                URLDecoder.decode(payload, "UTF-8").toByteArray(StandardCharsets.UTF_8)
            }
            bytes to mime
        } catch (_: Exception) {
            null
        }
    }

    private fun sanitizeFilename(raw: String?, fallback: String): String {
        val leaf = raw?.substringAfterLast('/')?.substringAfterLast('\\')?.trim().orEmpty()
        val cleaned = leaf.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(96)
        return cleaned.ifBlank { fallback }
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics,
        ).toInt()
}
