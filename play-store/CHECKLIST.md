# Play Store launch checklist — Letter Link

## Done in this repo
- [x] `targetSdkVersion` 36 / `minSdkVersion` 24
- [x] Application id `com.letterlink.wordpuzzle`
- [x] Version `1.0.2` (`versionCode` 3)
- [x] Release signing wired via `android/keystore.properties`
- [x] Branded launcher icons + splash
- [x] Privacy policy file (`privacy-policy.html`)
- [x] Listing copy + Data safety answers
- [x] In-app Privacy Policy entry in Settings
- [x] `npm run android:bundle` → signed AAB when keystore exists

## You must still do (Play Console / device)
1. Run once: `powershell -File scripts/create-upload-keystore.ps1`  
   Backup `android/letter-link-upload.jks` + `android/keystore.properties` offline.
2. Host `privacy-policy.html` on a public **HTTPS** URL (GitHub Pages, your site, etc.).
3. Create the Play app, paste listing from `LISTING.md`, set privacy URL.
4. Complete **Data safety** using `DATA_SAFETY.md` and **Content rating** (IARC).
5. Upload AAB from `android/app/build/outputs/bundle/release/app-release.aab`.
6. Add phone screenshots + feature graphic from `play-store/assets/`.
7. Internal testing track → install on a phone → full play session.
8. Promote to production when testing looks good.

## Build commands
```bash
npm test
npm run play:keystore    # once — backup the .jks + keystore.properties offline
npm run android:bundle   # needs JDK 21 (Capacitor 7)
```

AAB output:
- `android/app/build/outputs/bundle/release/app-release.aab`
- `play-store/release/LetterLink-1.0.2.aab` (copy)

## Notes
- Capacitor 7 requires **JDK 21** (Microsoft OpenJDK 21 is fine).
- First Play upload may ask for **Play App Signing** — accept Google’s app signing; keep your **upload** keystore safe.
- Do not commit `*.jks` or `keystore.properties`.
- Host `privacy-policy.html` publicly over HTTPS and paste that URL in Play Console.
