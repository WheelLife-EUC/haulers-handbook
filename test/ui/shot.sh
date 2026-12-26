#!/bin/sh
# shot.sh <name[=file.html]> <out.png> [width] [height] [options of shot.cjs]: the picture of one part or example page of the gallery, up to three tries, at low priority.
#   sh test/ui/shot.sh home /c/…/home.png 1280 1400      sh test/ui/shot.sh parts-numbers out.png 1292 1398 --letters=125
# At most ten pictures are taken at the same time on this PC: whoever comes later waits for a seat, a folder ui-seat-1 to 10 in the temp folder. A seat of somebody who was stopped is free again after two minutes.
here=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)
name=$1; out=$2; width=${3:-1292}; height=${4:-1398}
shift; shift; [ $# -gt 0 ] && shift; [ $# -gt 0 ] && shift
case "$name" in real) page="$here/real.html" ;; *.html*) page="$name" ;; *) page="$here/gallery.html#$name" ;; esac
cd "$here/../.." || exit 1
seats=${TEMP:-/tmp}; seat=
sit() { waited=0; while :; do for n in 1 2 3 4 5 6 7 8 9 10; do if mkdir "$seats/ui-seat-$n" 2>/dev/null; then seat="$seats/ui-seat-$n"; return; fi; done; waited=$((waited + 1)); [ $((waited % 20)) -eq 0 ] && find "$seats" -maxdepth 1 -name 'ui-seat-*' -mmin +2 \( -type f -delete -o -exec rmdir {} + \) 2>/dev/null; sleep 0.5; done; }
rise() { [ -n "$seat" ] && rmdir "$seat" 2>/dev/null; seat=; }
trap rise EXIT; trap 'exit 1' INT TERM HUP
for i in 1 2 3; do
  sit
  says=$(nice -n 10 npx electron "$here/shot.cjs" "$page" "$out" "$width" "$height" "$@" 2>&1 | grep -v '^ *$' | grep -v 'cache_util\|gpu_disk_cache\|disk_cache')
  rise
  case "$says" in *saved*) echo "$says"; exit 0 ;; esac
done
echo "$says"; exit 1
