set -o pipefail; cd ~/apex-render/hero/r3
~/apex-render/blender/blender -b --python-exit-code 1 --python $HOME/apex-render/hero/r3/src/build.py -- near 2>&1 | grep --line-buffered -v '^Fra:\|^Saved\|^ Time\|Remaining\|^$\|Rendered\|| render\|width .* line\|  cut [0-9]' || exit 1
~/apex-render/blender/blender -b --python-exit-code 1 --python $HOME/apex-render/hero/r3/src/build.py -- mid 2>&1 | grep --line-buffered -v '^Fra:\|^Saved\|^ Time\|Remaining\|^$\|Rendered\|| render\|width .* line\|  cut [0-9]' || exit 1
~/apex-render/blender/blender -b --python-exit-code 1 --python $HOME/apex-render/hero/r3/src/build.py -- far 2>&1 | grep --line-buffered -v '^Fra:\|^Saved\|^ Time\|Remaining\|^$\|Rendered\|| render\|width .* line\|  cut [0-9]' || exit 1
~/apex-render/blender/blender -b --python-exit-code 1 --python $HOME/apex-render/hero/r3/src/export.py -- near dark 2>&1 | grep --line-buffered -v '^Fra:\|^Saved\|^ Time\|Remaining\|^$\|Rendered\|| render\|width .* line\|  cut [0-9]' || exit 1
