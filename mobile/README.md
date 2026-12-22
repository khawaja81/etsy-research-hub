# Etsy Hub — Android shell (Capacitor)

This folder wraps the deployed Etsy Research Hub site in a native Android app.
The app is a thin shell: it loads the live site from `server.url` in
`capacitor.config.json`, so the Etsy/Gemini APIs, login cookies and every
feature behave exactly as they do in the browser. Publishing a new version of
the site needs no new APK.

## Before building

1. Put the live URL in `capacitor.config.json`:

   ```json
   "server": { "url": "https://your-service.onrender.com" }
   ```

2. Install the toolchain (not present on this machine yet):
   - **JDK 21** — Gradle 8.11 does not run on JDK 24. Point `JAVA_HOME` at it.
   - **Android SDK** with platform 35 + build-tools 35, via Android Studio or
     the command-line tools. Set `ANDROID_HOME`.

## Build

```bash
cd mobile
npm install
npx cap sync android
cd android
gradlew.bat assembleDebug      # debug APK, installable by sideloading
```

Output: `mobile/android/app/build/outputs/apk/debug/app-debug.apk` — copy it to
the phone and install (Unknown Sources must be allowed).

For Play Store, build a signed release instead:

```bash
gradlew.bat bundleRelease       # .aab for Play Store
```

Release builds need a keystore; see
https://capacitorjs.com/docs/android/deploying-to-google-play

## No APK? Use the PWA

The site is installable as-is: open it in the phone's Chrome or Safari and
choose **Add to Home Screen**. Same icon, splash and full-screen window, no
build tools and no store needed.

## Branding

Launcher icons and splash screens are generated from the brand colour
`#f1641e`. They live in `android/app/src/main/res/` (`mipmap-*` for icons,
`drawable-*` for splash). Regenerate or replace those PNGs to rebrand.
