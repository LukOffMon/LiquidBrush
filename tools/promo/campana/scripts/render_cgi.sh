#!/usr/bin/env bash
# Render reanudable: scripts/render_cgi.sh P01 P02 ... (se salta los cuadros que ya existen)
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}"; cd "$(dirname "$0")/.."; mkdir -p salida
for p in "$@"; do "$B" -b --factory-startup -P blender/planos.py -- "$p" > "salida/$p.log" 2>&1; echo "$p: $(ls remotion/public/cgi/$p | wc -l) cuadros"; done
