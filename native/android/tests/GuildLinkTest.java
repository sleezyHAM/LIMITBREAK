package dev.pages.limitbreak_ascent;

public final class GuildLinkTest {
    public static void main(String[] args) {
        String home = "https://limitbreak-ascent.pages.dev/";
        String invite = home + "#guild=Ab0_99-q12";
        String slashless = "https://limitbreak-ascent.pages.dev#guild=Ab0_99-q12";
        if (!GuildLink.destination(home, invite).equals(invite)) throw new AssertionError("invite");
        if (!GuildLink.destination(home, slashless).equals(invite))
            throw new AssertionError("slashless invite");
        for (String url : new String[] {null, home, home + "?name=abc#guild=secret",
                home + "#guild=extra&other", home + "#guild=", home + "#guild=" + "x".repeat(351),
                "https://limitbreak-ascent.pages.dev#guild=",
                "https://limitbreak-ascent.pages.dev.evil.test/#guild=123",
                "https://other.invalid/#guild=123", home + "android/LIMITBREAK.apk"}) {
            if (!GuildLink.destination(home, url).equals(home)) throw new AssertionError("route");
        }
        System.out.println("PASS launcher invite routing and default origin");
    }
}
