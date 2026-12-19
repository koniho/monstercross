#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

# Keep Bundler's installs and configuration inside this checkout.
if [ -x /opt/homebrew/opt/ruby@3.3/bin/bundle ]; then
    export PATH="/opt/homebrew/opt/ruby@3.3/bin:$PATH"
    # Some Homebrew installs lack OpenSSL's default cert.pem symlink.
    # Use the installed CA bundle for this process without changing system trust.
    if [ -z "${SSL_CERT_FILE:-}" ] && [ -z "${SSL_CERT_DIR:-}" ] && \
        [ ! -r /opt/homebrew/etc/openssl@3/cert.pem ] && [ -r /opt/homebrew/etc/ca-certificates/cert.pem ]; then
        export SSL_CERT_FILE=/opt/homebrew/etc/ca-certificates/cert.pem
    fi
fi
export BUNDLE_GEMFILE="$PWD/Gemfile" BUNDLE_PATH="$PWD/vendor/bundle"
export BUNDLE_USER_HOME="$PWD/.bundle" BUNDLE_DISABLE_SHARED_GEMS=true
export FASTLANE_SKIP_UPDATE_CHECK=1 FASTLANE_OPT_OUT_USAGE=1 FASTLANE_HIDE_GITHUB_ISSUES=1
if [ "${1-}" = android ]; then
    # Use only this game's local credentials. Explicit settings work on CI.
    play_dir="$HOME/.config/monstercross/play"
    if [ -z "${MCX_PLAY_KEY_FILE:-}" ] && [ -f "$play_dir/play-service-account.json" ]; then
        export MCX_PLAY_KEY_FILE="$play_dir/play-service-account.json"
    fi
    if [ -z "${MCX_UPLOAD_STORE_FILE:-}" ] && [ -f "$play_dir/upload.p12" ] && [ "$(uname)" = Darwin ]; then
        export MCX_UPLOAD_STORE_FILE="$play_dir/upload.p12" MCX_UPLOAD_KEY_ALIAS=monstercross-upload
        export MCX_MAC_UPLOAD_KEYCHAIN=1
    fi
    # Respect an explicitly selected JDK and SDK.
    if [ -z "${JAVA_HOME:-}" ] && [ -d /opt/homebrew/opt/openjdk@21 ]; then
        export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
    fi
    if [ -z "${ANDROID_HOME:-}" ] && [ -d /opt/homebrew/share/android-commandlinetools/platforms ]; then
        export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
    fi
fi
if [ "${1-}" = setup ]; then
    exec bundle install --jobs 4
fi
exec bundle exec fastlane "$@"
