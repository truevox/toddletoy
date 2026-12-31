#!/usr/bin/env bash
# Manual release job only. Never put signing credentials in the repository.
set -euo pipefail
umask 077
: "${TODDLETOY_UPLOAD_KEYSTORE_BASE64:?Configure release keystore secret}"
: "${TODDLETOY_UPLOAD_STORE_PASSWORD:?Configure store password secret}"
: "${TODDLETOY_UPLOAD_KEY_PASSWORD:?Configure key password secret}"
: "${TODDLETOY_UPLOAD_KEY_ALIAS:?Configure upload key alias}"
: "${TODDLETOY_UPLOAD_CERT_SHA256:?Configure expected upload certificate SHA-256}"
[[ $# -eq 2 ]] || { echo 'usage: sign-aab.sh INPUT_UNSIGNED_AAB OUTPUT_SIGNED_AAB' >&2; exit 2; }
[[ -f "$1" && ! -e "$2" ]] || { echo 'Input must exist; output must not exist' >&2; exit 2; }
keydir=$(mktemp -d)
trap 'rm -rf -- "$keydir"' EXIT
printf '%s' "$TODDLETOY_UPLOAD_KEYSTORE_BASE64" | base64 --decode > "$keydir/upload.keystore"
expected=$(printf '%s' "$TODDLETOY_UPLOAD_CERT_SHA256" | tr -d ':' | tr '[:lower:]' '[:upper:]')
[[ "$expected" =~ ^[0-9A-F]{64}$ ]] || { echo 'Invalid expected fingerprint' >&2; exit 1; }
actual=$(LC_ALL=C keytool -J-Duser.language=en -J-Duser.country=US -list -v -keystore "$keydir/upload.keystore" -alias "$TODDLETOY_UPLOAD_KEY_ALIAS" -storepass:env TODDLETOY_UPLOAD_STORE_PASSWORD | awk '/SHA256:/{print $2; exit}' | tr -d ':' | tr '[:lower:]' '[:upper:]')
[[ "$actual" == "$expected" ]] || { echo 'Upload certificate fingerprint mismatch' >&2; exit 1; }
# Stage privately; publish the output only after a successful signature check.
jarsigner -keystore "$keydir/upload.keystore" -storepass:env TODDLETOY_UPLOAD_STORE_PASSWORD -keypass:env TODDLETOY_UPLOAD_KEY_PASSWORD -signedjar "$keydir/signed.aab" "$1" "$TODDLETOY_UPLOAD_KEY_ALIAS"
LC_ALL=C jarsigner -J-Duser.language=en -J-Duser.country=US -verify "$keydir/signed.aab" > "$keydir/verify.log"
grep -Fq 'jar verified.' "$keydir/verify.log"
cp "$keydir/signed.aab" "$2"
echo 'AAB signature verified against configured upload key.'
sha256sum "$2"
