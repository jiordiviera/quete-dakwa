#!/usr/bin/env bash
# usage: fetch_overpass.sh S W N E out.json  (cached; skips if out exists)
set -e
S=$1; W=$2; N=$3; E=$4; OUT=$5
[ -s "$OUT" ] && { echo "cache hit $OUT"; exit 0; }
Q="[out:json][timeout:120];(way[highway]($S,$W,$N,$E);way[building]($S,$W,$N,$E);relation[building]($S,$W,$N,$E);way[landuse]($S,$W,$N,$E);way[leisure]($S,$W,$N,$E);way[natural]($S,$W,$N,$E);way[waterway]($S,$W,$N,$E);way[barrier]($S,$W,$N,$E);node[shop]($S,$W,$N,$E);node[amenity]($S,$W,$N,$E);node[highway~\"traffic_signals|bus_stop|crossing\"]($S,$W,$N,$E);node[natural=tree]($S,$W,$N,$E);way[shop]($S,$W,$N,$E);way[amenity]($S,$W,$N,$E););out body geom;"
for try in 1 2 3 4; do
  for EP in https://overpass-api.de/api/interpreter https://overpass.kumi.systems/api/interpreter https://overpass.private.coffee/api/interpreter; do
    curl -s -m 180 -A "quete-dakwa-research/0.1" --data-urlencode "data=$Q" "$EP" -o "$OUT.tmp" || true
    if jq -e '.elements' "$OUT.tmp" >/dev/null 2>&1; then mv "$OUT.tmp" "$OUT"; echo "ok from $EP"; exit 0; fi
  done
  sleep $((10*try))
done
rm -f "$OUT.tmp"; echo "FAILED" >&2; exit 1
