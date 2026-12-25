#!/data/data/com.termux/files/usr/bin/bash
SRC="/storage/emulated/0/Pictures/facebook"
DST="$HOME/nti-official-portal/public/images"
mkdir -p "$DST"

copy_if() {
  if [ -f "$SRC/$1" ]; then
    cp "$SRC/$1" "$DST/$2"
    echo "Copied $2"
  else
    echo "Missing $SRC/$1"
  fi
}

copy_if "1798051258839.jpg" "pillar-fiber.jpg"
copy_if "1798051458056.jpg" "pillar-ai-tutor.jpg"
copy_if "1798051497980.jpg" "pillar-farming.jpg"
copy_if "1798051545347.jpg" "pillar-autonomous.jpg"
copy_if "1798051604334.jpg" "pillar-health.jpg"
copy_if "1798051684942.jpg" "pillar-water.jpg"
copy_if "1798051873072.jpg" "pillar-parties.jpg"
copy_if "1798052019795.jpg" "pillar-hall.jpg"
copy_if "1798052146948.jpg" "pillar-solution.jpg"
copy_if "1798051205956.jpg" "nti-registration.jpg"
