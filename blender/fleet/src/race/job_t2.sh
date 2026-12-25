set -o pipefail; cd ~/apex-render/hero/r3
~/apex-render/blender/blender -b --python-exit-code 1 --python $HOME/apex-render/hero/r3/src/scene.py -- w=960 spp=24 paint=dark shots=nose,lamp,wheel,wheelr,intake,cabin,diff,deck tag=b_ 2>&1 | grep --line-buffered -v '^Fra:\|^Saved\|^ Time\|Remaining\|^$\|Rendered\|| render\|width .* line\|  cut [0-9]' || exit 1
