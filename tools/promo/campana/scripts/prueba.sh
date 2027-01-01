#!/usr/bin/env bash
# Fotogramas de prueba: scripts/prueba.sh <carpeta> P01:30,90 P02:60 ...
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; cd "$(dirname "$0")/.."; D=$1; shift
for x in "$@"; do "$B" -b --factory-startup -P blender/planos.py -- ${x%%:*} --cuadros ${x##*:} --escala ${E:-50} --muestras ${M:-24} --a "$D" 2>&1 | grep -E "LISTO|Error|error|line [0-9]+|not found" ; done
