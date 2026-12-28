package dev.pages.limitbreak_ascent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GuildLinkUnitTest {
    private val root = "https://limitbreak-ascent.pages.dev/"
    private val invite = "${root}#guild=AbC123_-xyz"

    @Test
    fun routesCanonicalAndSlashlessGuildInvites() {
        assertEquals(invite, GuildLink.destination(root, invite))
        assertEquals(
            invite,
            GuildLink.destination(root, "https://limitbreak-ascent.pages.dev#guild=AbC123_-xyz"),
        )
        assertEquals("#guild=AbC123_-xyz", GuildLink.extractFragment(root, invite))
        assertEquals(
            "#guild=AbC123_-xyz",
            GuildLink.extractFragment(
                root,
                "https://limitbreak-ascent.pages.dev#guild=AbC123_-xyz",
            ),
        )
    }

    @Test
    fun rejectsMalformedOrUntrustedLinks() {
        val rejected = listOf(
            null,
            "",
            root,
            "https://limitbreak-ascent.pages.dev/?recover=secret",
            "${root}other#guild=AbC123",
            "https://evil.example/#guild=AbC123",
            "${root}#guild=",
            "${root}#guild=bad/token",
            "${root}#guild=bad%20token",
            "${root}#guild=${"a".repeat(351)}",
        )
        for (url in rejected) {
            assertEquals("Expected fallback for $url", root, GuildLink.destination(root, url))
            assertNull("Expected null fragment for $url", GuildLink.extractFragment(root, url))
        }
    }
}
