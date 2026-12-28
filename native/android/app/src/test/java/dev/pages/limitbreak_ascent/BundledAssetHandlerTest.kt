package dev.pages.limitbreak_ascent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BundledAssetHandlerTest {
    @Test
    fun resolvesRootAndNormalAssetPaths() {
        assertEquals("www/index.html", BundledAssetHandler.resolveAssetPath(null))
        assertEquals("www/index.html", BundledAssetHandler.resolveAssetPath(""))
        assertEquals("www/index.html", BundledAssetHandler.resolveAssetPath("/"))
        assertEquals("www/assets/app.js", BundledAssetHandler.resolveAssetPath("/assets/app.js"))
        assertEquals("www/assets/wllama.wasm", BundledAssetHandler.resolveAssetPath("/assets/wllama.wasm"))
        assertEquals("www/icons/icon-192.png", BundledAssetHandler.resolveAssetPath("/icons/icon-192.png"))
    }

    @Test
    fun blocksTraversalAndExcludedFiles() {
        val blocked = listOf(
            "/../secret.txt",
            "/assets/../../AndroidManifest.xml",
            "/assets/./index.html",
            "/assets//app.js",
            "/assets\\app.js",
            "/assets/\u0000app.js",
            "/sw.js",
            "/_headers",
            "/android/LIMITBREAK.apk",
            "/.well-known/assetlinks.json",
        )
        for (path in blocked) {
            assertNull("Expected blocked path: $path", BundledAssetHandler.resolveAssetPath(path))
        }
    }

    @Test
    fun returnsExpectedMimeTypes() {
        assertEquals("text/html", BundledAssetHandler.mimeTypeFor("www/index.html"))
        assertEquals("application/javascript", BundledAssetHandler.mimeTypeFor("www/assets/main.js"))
        assertEquals("text/css", BundledAssetHandler.mimeTypeFor("www/assets/style.css"))
        assertEquals("application/wasm", BundledAssetHandler.mimeTypeFor("www/assets/wllama.wasm"))
        assertEquals("font/woff2", BundledAssetHandler.mimeTypeFor("www/fonts/inter.woff2"))
        assertEquals("image/svg+xml", BundledAssetHandler.mimeTypeFor("www/icon.svg"))
        assertEquals("image/webp", BundledAssetHandler.mimeTypeFor("www/art/hero.webp"))
        assertEquals("application/json", BundledAssetHandler.mimeTypeFor("www/manifest.webmanifest"))
    }
}
