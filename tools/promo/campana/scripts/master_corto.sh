#!/usr/bin/env bash
# Exporta CAZA y GRITO: máster ProRes, MP4 final (≤ 30 MB, para enviarlo al móvil) y portada.
set -euo pipefail
cd "$(dirname "$0")/../remotion"
O=../salida/corto
python ../scripts/public_corto.py
C="-color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv"
exporta() { # composición, nombre, pista, tope de vídeo, cuadro de portada
  npx remotion render "$1" $O/_$1.mov --public-dir=public-corto --codec=prores --prores-profile=hq --muted --concurrency="${HILOS:-6}" --log=error
  ffmpeg -v error -y -i $O/_$1.mov -i "public/$3.wav" -map 0:v -map 1:a -c:v copy $C -c:a pcm_s24le $O/$2_MASTER.mov
  ffmpeg -v error -y -i $O/_$1.mov -i "public/$3.wav" -map 0:v -map 1:a -vf format=yuv420p -c:v libx264 -preset slow -crf 17 -maxrate "$4" -bufsize "$4" -profile:v high -g 30 $C -c:a aac -b:a 256k -ar 48000 -movflags +faststart $O/$2.mp4
  ffmpeg -v error -y -i $O/_$1.mov -vf "select=eq(n\,$5)" -frames:v 1 $O/$2_PORTADA.png
  rm -f $O/_$1.mov
}
case "${1:-todo}" in caza | todo) exporta Caza LIQUID_DEPREDADOR caza 5M 235 ;; esac
case "${1:-todo}" in grito | todo) exporta Grito LIQUID_GRITO grito 11M 482 ;; esac
ls -lh $O
