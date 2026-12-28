package dev.pages.limitbreak_ascent

import android.content.Context
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException

/**
 * Serves the bundled offline Vite output from APK assets/www/ on the trusted production host.
 * External origins (cloud sync, Nostr relays, Open Library, Hugging Face, OpenStreetMap) pass through.
 */
class BundledAssetHandler(private val context: Context) {
    fun intercept(request: WebResourceRequest): WebResourceResponse? {
        val uri = request.url ?: return null
        if (uri.scheme != "https" || uri.host != TRUSTED_HOST) return null
        if (request.method != "GET") {
            return WebResourceResponse(
                "text/plain",
                "utf-8",
                405,
                "Method Not Allowed",
                mapOf("X-Content-Type-Options" to "nosniff"),
                ByteArrayInputStream(ByteArray(0)),
            )
        }
        val assetPath = resolveAssetPath(uri.path) ?: return notFound()
        return try {
            val stream = context.assets.open(assetPath)
            val mime = mimeTypeFor(assetPath)
            val encoding = if (isTextMime(mime)) "utf-8" else null
            WebResourceResponse(
                mime,
                encoding,
                200,
                "OK",
                mapOf(
                    "Cache-Control" to "no-cache",
                    "X-Content-Type-Options" to "nosniff",
                ),
                stream,
            )
        } catch (_: IOException) {
            notFound()
        }
    }

    private fun notFound(): WebResourceResponse =
        WebResourceResponse(
            "text/plain",
            "utf-8",
            404,
            "Not Found",
            mapOf("X-Content-Type-Options" to "nosniff"),
            ByteArrayInputStream(ByteArray(0)),
        )

    companion object {
        const val TRUSTED_HOST = "limitbreak-ascent.pages.dev"
        const val TRUSTED_ORIGIN = "https://$TRUSTED_HOST"

        fun resolveAssetPath(rawPath: String?): String? {
            if (rawPath.isNullOrEmpty() || rawPath == "/") return "www/index.html"
            if (rawPath.contains('\\') || rawPath.any { it.code < 0x20 }) return null
            val clean = rawPath.removePrefix("/")
            if (clean.isEmpty()) return "www/index.html"
            val segments = clean.split('/')
            if (segments.any { it.isEmpty() || it == "." || it == ".." }) return null
            if (
                clean == "sw.js" ||
                clean == "_headers" ||
                clean.startsWith("android/") ||
                clean.startsWith(".well-known/")
            ) {
                return null
            }
            return "www/$clean"
        }

        fun mimeTypeFor(path: String): String {
            val ext = path.substringAfterLast('.', "").lowercase()
            return when (ext) {
                "html" -> "text/html"
                "js", "mjs" -> "application/javascript"
                "css" -> "text/css"
                "json", "webmanifest" -> "application/json"
                "svg" -> "image/svg+xml"
                "png" -> "image/png"
                "webp" -> "image/webp"
                "jpg", "jpeg" -> "image/jpeg"
                "woff2" -> "font/woff2"
                "wasm" -> "application/wasm"
                "txt" -> "text/plain"
                else -> "application/octet-stream"
            }
        }

        private fun isTextMime(mime: String): Boolean =
            mime.startsWith("text/") ||
                mime == "application/javascript" ||
                mime == "application/json" ||
                mime == "image/svg+xml"
    }
}
