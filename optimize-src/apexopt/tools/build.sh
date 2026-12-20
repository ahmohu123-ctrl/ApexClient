#!/bin/bash
# Compile and jar one tree with javac, against an assembled 26.x runtime.
#   bash tools/build.sh <tree-dir> <runtime-dir>
# runtime-dir must hold client.jar plus the version's libraries in libs/.
set -euo pipefail
TREE="${1:?tree}"
RT="${2:?runtime dir}"
VER=$(python3 -c "import json,sys;print(json.load(open('$TREE/src/main/resources/fabric.mod.json'))['depends']['minecraft'].lstrip('~'))")
JAVAC=${JAVAC:-javac}
JAR=${JAR:-jar}
if ! command -v "$JAVAC" >/dev/null 2>&1; then
  echo "javac not found: set JAVAC=/path/to/jdk-21/bin/javac (JDK 21 or newer)" >&2
  exit 2
fi
OUT=/tmp/apexopt-out-$VER
CLS=/tmp/apexopt-cls-$VER
rm -rf "$OUT" "$CLS"; mkdir -p "$OUT" "$CLS" "$TREE/build/libs"
$JAVAC --release 21 -encoding UTF-8 -nowarn -proc:none -d "$OUT" \
  -cp "$RT/libs/client.jar:$RT/libs/*" $(find "$TREE/src/main/java" -name '*.java')
cp -r "$TREE/src/main/resources/." "$CLS/"
cp -r "$OUT/." "$CLS/"
JARFILE="$TREE/build/libs/apexoptimize-$VER-1.0.0.jar"
$JAR --create --file "$JARFILE" -C "$CLS" .
echo "built $JARFILE ($(stat -c%s "$JARFILE") bytes)"
