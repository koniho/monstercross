#!/bin/sh
set -eu
cd "$(dirname "$0")/../android"

# Only the release build gets the password. Keep it out of npm, fastlane
# arguments, long-lived Gradle daemons and the configuration cache.
if [ "${MCX_MAC_UPLOAD_KEYCHAIN:-}" = 1 ]; then
    MCX_UPLOAD_STORE_PASSWORD=$(/usr/bin/security find-generic-password \
        -s com.koniho.monstercross.play.upload -a monstercross-upload -w)
    test -n "$MCX_UPLOAD_STORE_PASSWORD"
    export MCX_UPLOAD_STORE_PASSWORD MCX_UPLOAD_KEY_PASSWORD="$MCX_UPLOAD_STORE_PASSWORD"
fi
exec ./gradlew :app:bundleRelease --console=plain --no-daemon --no-configuration-cache -PmcxSignUpload=true
