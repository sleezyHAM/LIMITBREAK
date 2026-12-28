package dev.pages.limitbreak_ascent;

final class GuildLink {
    private GuildLink() {}
    static String destination(String root, String url) {
        if (url == null) return root;
        String base = root.endsWith("/") ? root.substring(0, root.length() - 1) : root;
        String canonical = base + "/";
        String token = null;
        if (url.startsWith(canonical + "#guild=")) {
            token = url.substring((canonical + "#guild=").length());
        } else if (url.startsWith(base + "#guild=")) {
            token = url.substring((base + "#guild=").length());
        }
        if (token != null && token.length() <= 350 && token.matches("[A-Za-z0-9_-]+")) {
            return canonical + "#guild=" + token;
        }
        return root;
    }
}
