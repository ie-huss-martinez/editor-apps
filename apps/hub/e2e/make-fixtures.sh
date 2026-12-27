#!/usr/bin/env bash
# Generates the video tools' fixtures in fixtures/, from FFmpeg's synthetic
# sources: solid colours and sine tones, never a recording. Each colour is
# one the tests can tell apart in a decoded frame, so they can check which
# part of a video a tool kept, and in which order and which way up.
# Deterministic, so rerunning it rewrites the same bytes.
#
# - marks.webm: 3 seconds at 320 × 180 and 30 fps, VP8 and Opus. Its left
#   half is red for the first second, lime for the second and blue for the
#   third; its right half is white throughout. A 440 Hz tone.
# - join-a.webm: 1 second of red, 320 × 180, VP8 and Opus.
# - join-b.mp4: 1 second of lime, 320 × 180, H.264 and AAC.
# - join-c.webm: 1 second of blue, 180 × 320, portrait, VP8 and Opus.
#
# Each is at least a second long: video-sdk 0.11.1 measures a file's frame
# rate as the most frames in any one-second window, so a shorter file reads
# as a lower rate, and the first one sets a join's.
# - short.webm: half a second of red, 320 × 180 at 30 fps, VP8 and Opus,
#   which the tools refuse for that reason.
# - large.webm: 1 second of yellow, 2560 × 1440, VP8 without sound: a
#   picture as large as the SDK's warning for one, so it warns.
# - long.mp4: two minutes of grey, 320 × 180 at 30 fps, H.264 without
#   sound, whose unchanging frames take a few bytes each: long enough to
#   export that a test can act while it's being made.
set -euo pipefail
cd "$(dirname "$0")/fixtures"

exact=(-fflags +bitexact -flags:v +bitexact -flags:a +bitexact -map_metadata -1 -map_chapters -1)
vp8=(-c:v libvpx -deadline good -cpu-used 5 -crf 30 -b:v 100k -threads 1 -g 30 -pix_fmt yuv420p)
opus=(-c:a libopus -b:a 24k -ac 2)

ffmpeg -y -v error \
  -f lavfi -i "color=c=red:s=160x180:r=30:d=1" \
  -f lavfi -i "color=c=lime:s=160x180:r=30:d=1" \
  -f lavfi -i "color=c=blue:s=160x180:r=30:d=1" \
  -f lavfi -i "color=c=white:s=160x180:r=30:d=3" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=3" \
  -filter_complex "[0][1][2]concat=n=3:v=1:a=0[left];[left][3]hstack[v]" \
  -map "[v]" -map 4 "${vp8[@]}" "${opus[@]}" "${exact[@]}" -shortest marks.webm

ffmpeg -y -v error \
  -f lavfi -i "color=c=red:s=320x180:r=30:d=1" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=1" \
  "${vp8[@]}" "${opus[@]}" "${exact[@]}" -shortest join-a.webm

ffmpeg -y -v error \
  -f lavfi -i "color=c=lime:s=320x180:r=30:d=1" \
  -f lavfi -i "sine=frequency=660:sample_rate=48000:duration=1" \
  -c:v libx264 -preset veryfast -profile:v high -pix_fmt yuv420p -threads 1 -g 15 \
  -c:a aac -b:a 64k -ac 2 -movflags +faststart "${exact[@]}" -shortest join-b.mp4

ffmpeg -y -v error \
  -f lavfi -i "color=c=blue:s=180x320:r=30:d=1" \
  -f lavfi -i "sine=frequency=880:sample_rate=48000:duration=1" \
  "${vp8[@]}" "${opus[@]}" "${exact[@]}" -shortest join-c.webm

ffmpeg -y -v error \
  -f lavfi -i "color=c=red:s=320x180:r=30:d=0.5" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=0.5" \
  "${vp8[@]}" "${opus[@]}" "${exact[@]}" -shortest short.webm

ffmpeg -y -v error \
  -f lavfi -i "color=c=yellow:s=2560x1440:r=30:d=1" \
  "${vp8[@]}" "${exact[@]}" large.webm

ffmpeg -y -v error \
  -f lavfi -i "color=c=gray:s=320x180:r=30:d=120" \
  -c:v libx264 -preset veryslow -crf 51 -profile:v high -pix_fmt yuv420p -threads 1 -g 3600 -bf 16 \
  -movflags +faststart "${exact[@]}" long.mp4
