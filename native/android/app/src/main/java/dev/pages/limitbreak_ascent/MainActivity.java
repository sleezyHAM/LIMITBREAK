package dev.pages.limitbreak_ascent;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Keep navigation on the production origin. The game validates and confirms guild enrollment. */
public final class MainActivity extends LauncherActivity {
    private Intent sanitize(Intent incoming) {
        String root = getString(R.string.launch_url);
        String candidate =
                incoming != null && Intent.ACTION_VIEW.equals(incoming.getAction())
                        ? incoming.getDataString()
                        : null;
        String url = GuildLink.destination(root, candidate);
        return new Intent(Intent.ACTION_VIEW, Uri.parse(url));
    }

    @Override
    protected void onCreate(Bundle state) {
        setIntent(sanitize(getIntent()));
        super.onCreate(state);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        Intent safe = sanitize(intent);
        setIntent(safe);
        super.onNewIntent(safe);
        if (!safe.getDataString().equals(getString(R.string.launch_url))) {
            recreate();
        }
    }
}
