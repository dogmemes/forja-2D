#!/bin/sh
# Compila el APK de Forja 2D (editor + exportador de APK) sin Android Studio.
# Necesita: aapt, zipalign, apksigner, dx (paquete dalvik-exchange), un JDK y android.jar (API 23).
#   apt install aapt zipalign apksigner dalvik-exchange libandroid-23-java openjdk-17-jdk-headless
set -e
cd "$(dirname "$0")"
ROOT=$(pwd)/..
OUT=$(pwd)/out; rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/assets/editor"
AJAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
DX=${DX:-/usr/lib/android-sdk/build-tools/debian/dx}

echo "== Java =="
javac -encoding UTF-8 --release 8 -nowarn -cp "$AJAR" -d "$OUT/classes" src/com/forja2d/editor/*.java 2>&1 | grep -v "^Note\|warning" || true
"$DX" --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"

echo "== Plantilla del reproductor (player.apk) =="
aapt package -f -M manifest-player/AndroidManifest.xml -S res -I "$AJAR" -0 arsc --min-sdk-version 24 --target-sdk-version 33 -F "$OUT/player.apk"
(cd "$OUT" && aapt add player.apk classes.dex >/dev/null)

echo "== Editor =="
for f in "$ROOT"/app/*; do
  case "$(basename "$f")" in jugador.exe|lanzador.exe|main.js|preload.js|native_export.js) ;; *) cp "$f" "$OUT/assets/editor/";; esac
done
echo "/* no disponible en Android */" > "$OUT/assets/editor/native_export.js"
cp "$OUT/player.apk" "$OUT/assets/player.apk"
aapt package -f -M manifest-editor/AndroidManifest.xml -S res -A "$OUT/assets" -I "$AJAR" -0 arsc --min-sdk-version 24 --target-sdk-version 33 -F "$OUT/editor.unaligned.apk"
(cd "$OUT" && aapt add editor.unaligned.apk classes.dex >/dev/null)
zipalign -p -f 4 "$OUT/editor.unaligned.apk" "$OUT/editor.aligned.apk"

[ -f forja.keystore ] || keytool -genkeypair -keystore forja.keystore -storepass forja2d -keypass forja2d -alias forja -keyalg RSA -keysize 2048 -validity 30000 -dname "CN=Forja 2D" >/dev/null 2>&1
apksigner sign --ks forja.keystore --ks-pass pass:forja2d --key-pass pass:forja2d --min-sdk-version 24 --out "$ROOT/Forja2D.apk" "$OUT/editor.aligned.apk"
apksigner verify -v --min-sdk-version 24 "$ROOT/Forja2D.apk" | head -6
ls -la "$ROOT/Forja2D.apk"
