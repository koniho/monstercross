# MonsterCross store builds

Run the commands from the repository root. All three apps use `com.koniho.monstercross`. The web game and the other games on this machine have no dependency on these lanes.

## Set up this checkout

Use Node 24, Ruby 3.3 or newer and Bundler. The wrapper can find Homebrew Ruby 3.3 on an Apple Silicon Mac. Android needs JDK 21 and Android SDK 37. The Apple targets need Xcode. The Mac target also uses XcodeGen.

```sh
npm ci
npm run fastlane -- setup
npm run fastlane -- lanes
npm run test:fastlane
```

[Gemfile.lock](../Gemfile.lock) pins the toolchain. The wrapper keeps gems in `vendor/bundle` and Bundler configuration in `.bundle`. Run setup again after a lockfile change.

## Local builds

These rebuild the game and include the music and artwork. They work without store credentials.

| Command after `npm run fastlane --` | Output |
| --- | --- |
| `android build` | `android/app/build/outputs/apk/debug/app-debug.apk` |
| `android check_bundle` | Unsigned `android/app/build/outputs/bundle/release/app-release.aab` with a check for versioned release notes |
| `ios build` | `build/ios-simulator/Build/Products/Debug-iphonesimulator/App.app` |
| `mac build` | `macos/build/Build/Products/Debug/MonsterCross.app` |

## Store artwork and keywords

Run `npm run store:art` with Chrome and FFmpeg installed. Set `CHROME_PATH` to use a different Chromium executable. The command renders the current title rider and game textures into opaque RGB files in `build/store-art/generated/`. It runs locally and leaves store listings untouched.

| File | Placement | Size |
| --- | --- | --- |
| `MonsterCross-Header.png` | App Store product page | 3840 × 1646 |
| `MonsterCross-Search.png` | App Store search results | 1920 × 1280 |
| `MonsterCross-Feature.png` | Google Play feature graphic | 1024 × 500 |

After changing the rider art, regenerate these files and check the cap and both hands in [Apple’s safe areas](https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications). Check both pedals in the full images. Use the same header and search art for all six Apple localizations.

The iPhone and Mac listings share the keyword lists in [fastlane/metadata/apple](../fastlane/metadata/apple). Each locale has a comma-separated `keywords.txt` with a [100-byte limit](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information). Check the saved values in App Store Connect when updating the listing.

## Google Play

Version code `1` was used for the first internal draft. Google Play signs the builds it distributes. Fastlane signs each bundle with the separate MonsterCross upload key.

### Check access and build locally

```sh
npm run fastlane -- android verify_access channel:internal
npm run fastlane -- android verify_access channel:closed
npm run fastlane -- android bundle
```

The first two commands read version codes without publishing. The third builds a signed bundle locally, checks its signature and matches the upload certificate against the SHA-256 fingerprint in [Fastfile](../fastlane/Fastfile). The signed copy lives in `build/play/MonsterCross-<versionCode>.aab`. An unsigned build leaves that copy intact.

### Upload a testing draft

Use a new `versionCode` in [android/app/build.gradle](../android/app/build.gradle) for each upload. Write 1 to 500 characters in `fastlane/metadata/android/en-US/changelogs/<versionCode>.txt`. For example, version code `2` needs `2.txt`.

The following commands **build, sign and upload** a draft using [fastlane Supply](https://docs.fastlane.tools/actions/upload_to_play_store/). Run just one for a given version code.

```sh
npm run fastlane -- android testing                    # Closed testing (alpha)
npm run fastlane -- android testing channel:internal   # Internal testing
```

The upload includes the release notes available for the version code in `fastlane/metadata/android/<locale>/changelogs/`. Store descriptions, screenshots and graphics stay unchanged. Activate the draft or promote the tested build separately in Play Console. There is no production lane or automatic upload on a push.

### Credentials

The Mac wrapper looks in `~/.config/monstercross/play/` for `upload.p12` and `play-service-account.json`. The signing script reads the password from the macOS Keychain item `com.koniho.monstercross.play.upload` for account `monstercross-upload`. Keep an encrypted backup of the keystore and its password. After an upload key reset, check the new upload certificate in [Play Console](https://play.google.com/console/) under **App integrity** and update `PLAY_UPLOAD_SHA256`.

The dedicated service account needs **View app information (read-only)** and **Release apps to testing tracks** on MonsterCross. Play includes read-only app quality access automatically. Leave account-wide permissions, production access and tester management off.

For another machine, set `MCX_PLAY_KEY_FILE` and `MCX_UPLOAD_STORE_FILE` to absolute paths outside this checkout. Provide `MCX_UPLOAD_KEY_ALIAS`, `MCX_UPLOAD_STORE_PASSWORD` and `MCX_UPLOAD_KEY_PASSWORD` through a secret manager. Explicit file paths override the Mac defaults.

## TestFlight

Both platforms use the same [MonsterCross record](https://appstoreconnect.apple.com/apps/6849331971/distribution/info). Set `MCX_APPLE_TEAM_ID` to the Apple Developer team ID for that record.

Increase `CURRENT_PROJECT_VERSION` for each new upload in the [iOS project](../ios/App/App.xcodeproj/project.pbxproj) or [Mac project specification](../macos/project.yml). The Mac project is regenerated at build time.

### Internal testing

Sign in to the team in Xcode. These commands **sign and upload** the game using Xcode's automatic signing and the [internal-only export settings](../fastlane/TestFlightInternal.plist). They work without a separate App Store Connect API key.

```sh
npm run fastlane -- ios internal
npm run fastlane -- mac internal
```

After Apple processes the uploads, open TestFlight in App Store Connect and add each build to **MonsterCross Internal**. The group uses manual build selection. Internal-only builds cannot go to external testers or App Review. Use a new build number for a wider release.

### App Store Connect API

Set `MCX_ASC_KEY_FILE` to the absolute path of a private team key configuration. It can be a Fastlane JSON file with `key_id`, `issuer_id` and `key`, or a JSON file with `key_id`, `issuer_id` and `key_file`. A relative `key_file` path resolves from the configuration file's folder. Keep both the JSON and the signing key outside this checkout. Fastlane reads the existing key in place.

### Private iPhone testers

Run `npm run fastlane -- ios testers` to compare DDDumpling's external `koniho-ios-testers` group with the private MonsterCross group of the same name. This command only reads the API. It prints the latest eligible build, beta review status, automatic notification setting and counts. A tester can be in the group with status `NOT_INVITED` while Apple reviews the build.

To invite missing testers, run `npm run fastlane -- ios testers invite:true`. This can send TestFlight invitations. It adds named testers by email, skips anonymous and revoked entries, leaves existing members in place and checks the result. The MonsterCross group must have its public link off and an eligible iPhone build submitted for beta review or already available. Each run is independent. Changes in one app do not propagate to the other.

### Standard TestFlight builds

For a build eligible for later App Review, configure the API key above and Apple distribution signing in Xcode, including the Mac installer certificate for the Mac package.

These commands **archive and upload** a build to TestFlight. They leave tester management and submission for review to App Store Connect.

```sh
npm run fastlane -- ios beta
npm run fastlane -- mac beta
```
