#!/usr/bin/env bash
# A lighter cut of every film thumbnail, for the cards on Work and home: the shorter side 720 px (never enlarged),
# 24 frames a second at most, no sound. Playing nine full-size films at once left no time to draw anything else.
# The full films stay as they are. Written beside them as <name>.thumb.mp4, and picked up by
# scripts/generate-projects-array.mjs.
# Run with: nix-shell -p ffmpeg --run "bash scripts/thumb-films.sh"
set -euo pipefail
cd "$(dirname "$0")/.."
grep -ho '"thumbnail": "[^"]*\.mp4"' src/content/projects/*.json | cut -d'"' -f4 | while read -r f; do
  in="public$f"; out="${in%.mp4}.thumb.mp4"
  read -r w h fps < <(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate -of csv=p=0 "$in" | tr ',' ' ')
  short=$(( w < h ? w : h )); rate=$(( ${fps%/*} / ${fps#*/} ))
  # a film that is already this small and this slow is used as it is
  if [ "$short" -le 720 ] && [ "$rate" -le 24 ]; then rm -f "$out"; echo "kept as it is  $f"; continue; fi
  for crf in 24 28 32; do
    ffmpeg -v error -y -nostdin -i "$in" -an \
      -vf "scale='if(lt(iw,ih),min(720,iw),-2)':'if(lt(iw,ih),-2,min(720,ih))',fps='min(24,source_fps)'" \
      -c:v libx264 -preset slow -crf "$crf" -pix_fmt yuv420p -movflags +faststart "$out"
    # the lighter cut should not be a bigger download than the film it stands in for
    [ "$(stat -c %s "$out")" -le "$(stat -c %s "$in")" ] && break
  done
  echo "$(du -k "$in" | cut -f1)K -> $(du -k "$out" | cut -f1)K (crf $crf)  $f"
done
