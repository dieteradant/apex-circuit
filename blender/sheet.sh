#!/bin/bash
# sheet.sh out.jpg pic... (2 across, up to 6)
out=$1; shift; n=$#; a=(); f=""; l=""; lay=""; i=0
for x in "$@"; do a+=(-i "$x"); f+="[${i}:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2[v${i}];"; l+="[v${i}]"; lay+="${lay:+|}$((i%2*960))_$((i/2*540))"; i=$((i+1)); done
ffmpeg -v error -y "${a[@]}" -filter_complex "${f}${l}xstack=inputs=${n}:layout=${lay}" -frames:v 1 -q:v 3 "$out"
