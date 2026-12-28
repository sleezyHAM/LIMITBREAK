package dev.pages.limitbreak_ascent

object GuildLink {
    private val TOKEN_PATTERN = Regex("[A-Za-z0-9_-]{1,350}")

    fun destination(root: String, url: String?): String {
        val fragment = extractFragment(root, url) ?: return root
        val canonical = if (root.endsWith("/")) root else "$root/"
        return canonical + fragment
    }

    fun extractFragment(root: String, url: String?): String? {
        if (url == null) return null
        val base = root.trimEnd('/')
        val canonical = "$base/"
        val token = when {
            url.startsWith("$canonical#guild=") -> url.substring("$canonical#guild=".length)
            url.startsWith("$base#guild=") -> url.substring("$base#guild=".length)
            else -> null
        } ?: return null
        return if (TOKEN_PATTERN.matches(token)) "#guild=$token" else null
    }
}
