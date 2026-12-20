#!/usr/bin/env python3
"""Fetch a client jar and the linux runtime libraries for one Minecraft version.

    python3 tools/fetch-runtime.py 26.4.1 /tmp/rt2641

Writes <dir>/libs/client.jar and <dir>/libs/*.jar. Assets are not fetched; a
client that needs them can download <assetIndex> the same way.
"""
import json, os, sys, urllib.request, concurrent.futures

VER, DIR = sys.argv[1], sys.argv[2]
LIBS = os.path.join(DIR, "libs")
os.makedirs(LIBS, exist_ok=True)


def allowed(rules):
    if not rules:
        return True
    ok = False
    for r in rules:
        m = True
        o = r.get("os")
        if o:
            if "name" in o and o["name"] != "linux":
                m = False
            if "arch" in o and o["arch"] not in ("x86_64", "amd64"):
                m = False
        if r.get("features"):
            m = False
        if m:
            ok = (r.get("action") == "allow")
    return ok


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    urllib.request.urlretrieve(url, path)
    return path


man = json.load(urllib.request.urlopen(
    "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", timeout=60))
url = next(v["url"] for v in man["versions"] if v["id"] == VER)
vj = json.load(urllib.request.urlopen(url, timeout=60))
json.dump(vj, open(os.path.join(DIR, "version.json"), "w"))

get(vj["downloads"]["client"]["url"], os.path.join(LIBS, "client.jar"))
jobs = []
for lib in vj["libraries"]:
    if not allowed(lib.get("rules")):
        continue
    a = lib.get("downloads", {}).get("artifact")
    if not a or not a.get("url"):
        continue
    jobs.append((a["url"], os.path.join(LIBS, os.path.basename(a["path"]))))
FAB = {
    "https://maven.fabricmc.net/net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar": "fabric-loader.jar",
    "https://maven.fabricmc.net/net/fabricmc/sponge-mixin/0.17.5+mixin.0.8.7/sponge-mixin-0.17.5+mixin.0.8.7.jar": "sponge-mixin.jar",
    "https://maven.fabricmc.net/net/fabricmc/intermediary/0.0.0/intermediary-0.0.0.jar": "intermediary.jar",
}
for u, n in FAB.items():
    jobs.append((u, os.path.join(LIBS, n)))
for a in ("asm", "asm-analysis", "asm-commons", "asm-tree", "asm-util"):
    jobs.append(("https://repo1.maven.org/maven2/org/ow2/asm/%s/9.10.1/%s-9.10.1.jar" % (a, a),
                 os.path.join(LIBS, a + ".jar")))
with concurrent.futures.ThreadPoolExecutor(max_workers=32) as ex:
    list(ex.map(lambda j: get(*j), jobs))
print("runtime ready in", DIR, "(%d jars)" % len(os.listdir(LIBS)))
