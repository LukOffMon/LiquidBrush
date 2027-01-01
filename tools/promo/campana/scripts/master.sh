#!/usr/bin/env bash
# Exporta los entregables a salida/. ProRes 4:2:2 10 bits como intermedio único; el MP4 sale de él.
set -euo pipefail
cd "$(dirname "$0")/../remotion"
O=../salida
for p in P01 P02 P03 P04 P05 P06 P07 P08 P09 P10; do n=$(ls public/cgi/$p | wc -l); [ "$n" -eq 119 ] || { echo "$p: $n/119 cuadros"; exit 1; }; done
[ "$(ls public/cgi/P11 | wc -l)" -eq 238 ] && [ "$(ls public/cgi/P12 | wc -l)" -eq 134 ] || { echo "Faltan cuadros de P11 o P12"; exit 1; }
cp public/cgi/P03/0085.png public/portada-cgi.png
npx remotion still Portada $O/LIQUID_COVER.png --image-format=png
npx remotion render Anuncio $O/_video.mov --codec=prores --prores-profile=hq --muted --concurrency="${HILOS:-6}"
C="-color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv"
ffmpeg -v error -y -i $O/_video.mov -i public/musica.wav -map 0:v -map 1:a -c:v copy $C -af volume=-1.5dB -c:a pcm_s24le -t 60 $O/LIQUID_MASTER.mov
ffmpeg -v error -y -i $O/_video.mov -i public/musica.wav -map 0:v -map 1:a -vf format=yuv420p -c:v libx264 -preset slow -crf 18 -maxrate 24M -bufsize 48M -profile:v high -g 30 $C -af volume=-1.5dB -c:a aac -b:a 320k -ar 48000 -t 60 -movflags +faststart $O/LIQUID_FINAL_60S.mp4
ls -lh $O/LIQUID_*
rm -f $O/_video.mov
