# LIMITBREAK for Android

[Download the signed APK](https://limitbreak-ascent.pages.dev/android/LIMITBREAK.apk) on Android 8 or later. This is a direct download outside Google Play. Open the downloaded file and follow Android's prompts. If the phone blocks installation, [open the game in Chrome](https://limitbreak-ascent.pages.dev/) instead. There is no purchase or subscription.

## Dedicated standalone app (2.0.0)

LIMITBREAK for Android now runs as a dedicated offline-first Android app rather than a browser-hosted Trusted Web Activity:

- **Offline bundle out of the box**: The full Vite web build is packaged directly inside the APK (`assets/www/`) and served locally from `BundledAssetHandler`. Your first launch works completely offline with no Chrome or browser-profile dependency.
- **Private app storage**: Local saves, IndexedDB data, training logs, and caches stay inside the Android app's private storage instead of sharing cookies or storage with a mobile browser.
- **Native Android backup and share**: **Save backup file** writes directly through Android's Storage Access Framework (`ACTION_CREATE_DOCUMENT`), and **Share backup** / **Share invite** use the native Android share sheet via a scoped `FileProvider`.
- **Optional biometric / screen-lock gate**: Enable **Biometric lock** inside **Settings** to cover the app with an obsidian privacy veil and require fingerprint, face unlock, or device PIN when opening or resuming LIMITBREAK.
- **Optional Health Connect integration**: Import workouts, daily steps, walking/running distance, and sleep duration from the past 30 days inside **Training Hall -> Health Connect** with a full preview before saving (steps, distance, and sleep never award XP or trigger penalties). You can also separately opt in under **Training Preferences** to write finished manual workouts back to Health Connect.
- **Native workout ergonomics**: Active workouts keep the screen awake (configurable in Training Preferences), schedule reliable background rest-timer notifications when the phone locks or you switch apps, and sync a compact home-screen widget showing your level, Daily Five progress, streak, or active session. System Back navigation closes open modals/dialogs and returns to **Home** before backgrounding; completions and level-ups trigger native `VibrationEffect` haptics; `#guild=` deep links route straight into the live app via `onNewIntent`.

## First launch

1. Open LIMITBREAK after installing. Because the game is bundled in the APK, it launches offline right away in its own private storage.
2. Each player uses a separate character. If moving from another device (or upgrading from an earlier browser-hosted 1.0.0 install), confirm **Saved to cloud** or export a backup file on the old installation, then use **Cloud saves -> Recover account** or **Import backup** in the dedicated Android app. To start fresh, create a character and choose **Cloud saves -> Create free account**. Store the recovery code privately away from your phone and enable automatic saves. See the [recovery guide](cloud.md).
3. To compete, one player opens **Live Rivals -> Create guild** and shares or copies a private invite from **Invite friends**. The other player taps the verified `#guild=` link or opens **Live Rivals -> Join guild** and pastes the invitation. Choose a distinct nickname, review the sharing notice, and join. Share only the guild invitation with friends; keep recovery codes separate.
4. Open the game online whenever you want to sync cloud saves or refresh live guild standings.

## Android release 2.0.0

- Package `dev.pages.limitbreak_ascent`, `versionCode 2`, `versionName 2.0.0`, minimum API 26, compile and target API 36. The Android package has no billing integration or advertising SDK. Cloud saves and Nostr Live Rivals remain compatible with web and iPhone.
- The native JavaScript bridge (`limitbreakNative`) is registered exclusively for the trusted origin (`https://limitbreak-ascent.pages.dev`) on the main frame using `WebViewCompat.addWebMessageListener`. External links open in the system browser and never receive the native bridge or recovery codes.
- Android App Links still verify [Digital Asset Links](https://developer.android.com/training/app-links/configure-assetlinks) against the release signing certificate. Keep the existing release signing key for seamless upgrades from `1.0.0` to `2.0.0`.
- Android project sources live under `native/android`. Building locally requires Node 24+, Java 17, Android SDK Platform 36, Build Tools 35.0.1, and Gradle 8.11.1.
  1. Bundle the latest web build into APK assets:
     ```bash
     npm run android:bundle
     ```
  2. Run Android JVM unit tests and build the unsigned release APK:
     ```bash
     gradle -p native/android :app:testDebugUnitTest :app:assembleRelease
     ```
  3. Sign with PowerShell 7 on the signing profile and rebuild `dist/`:
     ```powershell
     ./native/android/sign.ps1
     npm run build
     ```
  The signing script verifies v2 and v3 signatures and checks the published certificate before copying `LIMITBREAK.apk` to `public/android/LIMITBREAK.apk`. The signing key is stored in `%LOCALAPPDATA%\LIMITBREAK\Signing` with a Windows DPAPI-protected password. Never reinitialize the signer for updates.
- Automated verification runs in `.github/workflows/android.yml` (`npm test`, `npm run android:bundle`, `:app:testDebugUnitTest`, `:app:assembleDebug`, and `:app:assembleRelease`).
