#!/bin/bash
# Build هنجمة APK (com.hngma.games). Needs: JDK (java/keytool), Android build-tools (aapt2, d8, apksigner), platform android.jar, ecj.jar.
# Env: BT=<build-tools dir>  AJ=<android.jar path>  ECJ=<ecj.jar path>  KS=<keystore>  KSPASS=<store password>
set -e
cd "$(dirname "$0")"
rm -rf build && mkdir -p build/classes build/dex build/gen
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$AJ" --manifest AndroidManifest.xml -A assets \
  --java build/gen --min-sdk-version 23 --target-sdk-version 34 \
  --version-code "${VCODE:-2}" --version-name "${VNAME:-1.1}" build/res.zip
java -jar "$ECJ" -source 8 -target 8 -nowarn -bootclasspath "$AJ" -d build/classes \
  src/com/hngma/games/MainActivity.java build/gen/com/hngma/games/R.java
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --lib "$AJ" --min-api 23 --output build/dex \
  $(find build/classes -name '*.class')
zip -q -j build/base.apk build/dex/classes.dex
"$BT/zipalign" -f 4 build/base.apk build/aligned.apk
java -jar "$BT/lib/apksigner.jar" sign --ks "$KS" --ks-pass "pass:$KSPASS" --key-pass "pass:$KSPASS" \
  --ks-key-alias hngma --out hngma.apk build/aligned.apk
java -jar "$BT/lib/apksigner.jar" verify --print-certs hngma.apk
