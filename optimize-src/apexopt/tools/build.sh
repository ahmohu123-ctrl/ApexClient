#!/bin/bash
# Compile and jar one tree with javac, against an assembled 26.x runtime.
#   bash tools/build.sh <tree-dir> <runtime-dir>
# runtime-dir must hold client.jar plus the version's libraries in libs/.
#
# The 26.x client jar itself is compiled for Java 25 (class file 69.0), so the
# javac that reads it must be JDK 25 or newer. --release 21 keeps our own classes
# at Java 21, which is what the shipped jars contain.
set -euo pipefail
TREE="${1:?tree}"
RT="${2:?runtime dir}"
MODJSON="$TREE/src/main/resources/fabric.mod.json"
MCVER=$(python3 -c "import json;print(json.load(open('$MODJSON'))['depends']['minecraft'].lstrip('~'))")
MODVER=$(python3 -c "import json;print(json.load(open('$MODJSON'))['version'])")
JAVAC=${JAVAC:-javac}
JAR=${JAR:-jar}
if ! command -v "$JAVAC" >/dev/null 2>&1; then
  echo "javac not found: set JAVAC=/path/to/jdk-25/bin/javac (JDK 25 or newer)" >&2
  exit 2
fi
JV=$($JAVAC -version 2>&1 | awk '{print $2}' | cut -d. -f1)
if [ "${JV:-0}" -lt 25 ] 2>/dev/null; then
  echo "javac $JV cannot read the 26.x client jar (class file 69.0 = Java 25): use JDK 25 or newer" >&2
  exit 2
fi
OUT=/tmp/apexopt-out-$MCVER-$MODVER
CLS=/tmp/apexopt-cls-$MCVER-$MODVER
rm -rf "$OUT" "$CLS"; mkdir -p "$OUT" "$CLS" "$TREE/build/libs"
$JAVAC --release 21 -encoding UTF-8 -nowarn -proc:none -d "$OUT" \
  -cp "$RT/libs/client.jar:$RT/libs/*" $(find "$TREE/src/main/java" -name '*.java')
cp -r "$TREE/src/main/resources/." "$CLS/"
cp -r "$OUT/." "$CLS/"
JARFILE="$TREE/build/libs/apexoptimize-$MCVER-$MODVER.jar"
$JAR --create --file "$JARFILE" -C "$CLS" .
echo "built $JARFILE ($(stat -c%s "$JARFILE") bytes)"
