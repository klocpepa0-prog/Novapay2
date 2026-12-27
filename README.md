# NOVAPAY – Exportable Android Project

Kompletní Android projekt (Kotlin + Jetpack Compose + Material 3 + Firebase Auth & Cloud Firestore), připravený pro export a sestavení do instalačního souboru **APK / AAB**.

## Parametry projektu
- **Název aplikace:** NOVAPAY
- **Application ID:** `com.aistudio.novapay.qvxkmp`
- **Min SDK:** 24 (Android 7.0+)
- **Compile / Target SDK:** 37
- **Java compatibility:** 11
- **Backend:** Firebase Auth (Google Sign-In přes Jetpack Credential Manager) + Cloud Firestore

## Sestavení APK přímo v AI Studio
1. Otevři menu nastavení projektu v AI Studio.
2. Zvol **Export → APK / AAB** nebo **Export → ZIP** pro stažení celého Android projektu.

## Sestavení APK v Android Studio
1. Rozbal exportovaný ZIP a otevři složku v **Android Studio**.
2. Nech proběhnout Gradle Sync (`app/google-services.json` a `app/src/main/res/values/firebase_applet_config.xml` jsou již součástí projektu).
3. Pro **Debug APK** zvol **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
   - Výstup: `app/build/outputs/apk/debug/app-debug.apk`
4. Pro **Release APK / AAB** použij **Build → Generate Signed Bundle / APK...** s vlastním keystore (`.jks`), případně nastav proměnné prostředí:
   - `KEYSTORE_PATH`
   - `STORE_PASSWORD`
   - `KEY_PASSWORD`

## Poznámka k Google Sign-In ve vlastním Release APK
Debug build už má SHA-1/SHA-256 otisk zaregistrovaný ve Firebase. Pokud budeš sestavovat **vlastní podepsaný Release APK**, přidej SHA-1 a SHA-256 otisk svého release keystore do nastavení Android aplikace ve **Firebase Console** (projekt `gen-lang-client-0985021679`, balíček `com.aistudio.novapay.qvxkmp`), aby Google Sign-In fungoval bez chyby.

## Sestavení z příkazové řádky
```bash
./gradlew :app:assembleDebug
```

## Bezpečnostní pravidla Firestore
Soubory `firestore.rules`, `firebase-blueprint.json`, `firebase.json` a `firestore.test.js` jsou přiloženy v kořeni projektu. Pravidla jsou již nasazena ve Firebase projektu.

> **Upozornění:** Virtuální karty (`DEMO`, prefix `0000 00`), zůstatky i bezkontaktní platby (`SIMULATOR ONLY`) slouží výhradně pro simulaci a demo účely. Nejedná se o skutečnou bankovní službu ani reálné platby.
