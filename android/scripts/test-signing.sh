#!/usr/bin/env bash
# Synthetic key, runner-local only. Exercise signing without release credentials.
set -euo pipefail
umask 077
[[ $# -eq 1 && -f "$1" ]]
testdir=$(mktemp -d)
trap 'rm -rf -- "$testdir"' EXIT
password='synthetic-smoke-test-only'
keytool -genkeypair -alias smoke -keyalg RSA -keysize 2048 -validity 2 -dname 'CN=ToddleToy signing smoke test' -keystore "$testdir/smoke.p12" -storetype PKCS12 -storepass "$password" -keypass "$password" > /dev/null 2>&1
export TODDLETOY_UPLOAD_KEYSTORE_BASE64=$(base64 -w0 "$testdir/smoke.p12")
export TODDLETOY_UPLOAD_STORE_PASSWORD="$password" TODDLETOY_UPLOAD_KEY_PASSWORD="$password" TODDLETOY_UPLOAD_KEY_ALIAS=smoke
fingerprint=$(LC_ALL=C keytool -J-Duser.language=en -J-Duser.country=US -list -v -keystore "$testdir/smoke.p12" -alias smoke -storepass "$password" | awk '/SHA256:/{print $2; exit}')
export TODDLETOY_UPLOAD_CERT_SHA256=$(printf '%064d' 0)
if android/scripts/sign-aab.sh "$1" "$testdir/wrong-key.aab"; then echo 'Wrong certificate unexpectedly accepted'; exit 1; fi
test ! -e "$testdir/wrong-key.aab"
export TODDLETOY_UPLOAD_CERT_SHA256="$fingerprint"
android/scripts/sign-aab.sh "$1" "$testdir/verified.aab"
test -s "$testdir/verified.aab"
echo 'Synthetic-key signing test passed; signed test bundle and key discarded.'
