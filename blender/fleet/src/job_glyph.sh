set -o pipefail; cd ~/apex-render/fleet; export CAR=auvrel-mistral-trophee OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4
~/apex-render/blender/blender -b --python-exit-code 1 --python $HOME/apex-render/fleet/tool/glyphs.py --  2>&1 | grep --line-buffered -v '^Fra:\|^Saved\|^ Time\|Remaining\|^$\|Rendered\|| render\|width .* line' || exit 1
