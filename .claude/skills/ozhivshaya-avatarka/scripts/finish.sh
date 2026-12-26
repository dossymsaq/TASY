#!/usr/bin/env bash
# finish.sh вход.mp4 выход.mp4 [музыка.mp3]: 1080x1920, 30 fps, ~-14 LUFS + лист кадров.
set -euo pipefail
[ $# -ge 2 ] || { echo "Использование: $0 вход.mp4 выход.mp4 [музыка.mp3]" >&2; exit 2; }
in=$1; out=$2; music=${3:-}
[ "$(realpath -m "$in")" != "$(realpath -m "$out")" ] || { echo "Вход и выход совпадают" >&2; exit 2; }
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$in")
has_audio=$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$in")
v="[0:v]scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,fps=30,unsharp=5:5:0.4,format=yuv420p[v]"
norm="loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000"
fade="afade=t=out:st=$(awk "BEGIN{d=$dur-0.5; print (d>0)?d:0}"):d=0.5"
args=(-i "$in"); map=(-map "[v]" -map "[a]")
if [ -n "$music" ]; then
  args+=(-stream_loop -1 -i "$music")
  if [ -n "$has_audio" ]; then
    a="[1:a]volume=0.35[m];[0:a][m]amix=inputs=2:duration=first:normalize=0,$fade,$norm[a]"
  else a="[1:a]$fade,$norm[a]"; fi
elif [ -n "$has_audio" ]; then a="[0:a]$fade,$norm[a]"
else a=""; map=(-map "[v]"); fi
ffmpeg -v error -y "${args[@]}" -filter_complex "$v${a:+;$a}" "${map[@]}" -t "$dur" \
  -c:v libx264 -preset medium -crf 18 -c:a aac -b:a 256k -movflags +faststart "$out"
ffmpeg -v error -y -i "$out" -vf "fps=1,scale=270:-1,tile=5x4" -frames:v 1 "${out%.*}_kadry.png"
echo "Готово: $out и ${out%.*}_kadry.png"
