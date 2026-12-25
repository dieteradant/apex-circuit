#!/bin/bash
# chain.sh : everything from the clothes that still have to fall to the files for the game, in one place in the queue
S=$HOME/apex-render/people/src; O=$HOME/apex-render/people/out; B="env BLENDER_USER_RESOURCES=$HOME/apex-render/people/cfg $HOME/apex-render/blender/blender -b"
ALL="film wave fold clap lean boy fist hipp sknee slap sclap sshade rumb shood mflag mwait pgun pwheel pjack pboard"
if [ "$1" = driver ]; then
  $B -t 8 --python-exit-code 3 --python $S/driver.py -- full > $O/log-driver.txt 2>&1 && $B -t 2 --python-exit-code 3 --python $S/arm.py > $O/log-arm.txt 2>&1; grep -hE '^ok|Error|line [0-9]+, in' $O/log-driver.txt $O/log-arm.txt | tail -6
  bash $S/many.sh low.py 3 arm driver ${@:2}; $B -t 8 --python-exit-code 3 --python $S/packdrv.py > $O/log-packdrv.txt 2>&1; grep -hE '^ok|kB|Error|line [0-9]+, in' $O/log-packdrv.txt | tail -5
fi
if [ "$1" = dress ]; then
  ( $B -t 4 --python-exit-code 3 --python $S/driver.py -- full > $O/log-driver.txt 2>&1 && $B -t 2 --python-exit-code 3 --python $S/arm.py > $O/log-arm.txt 2>&1; grep -hE '^ok|Error|line [0-9]+, in' $O/log-driver.txt $O/log-arm.txt | tail -6 ) &
  bash $S/many.sh high.py 4 ${@:2}; wait
fi
[ "$1" = people ] && [ -n "$2" ] && bash $S/many.sh high.py 4 ${@:2}
bash $S/many.sh low.py 6 $ALL
$B -t 8 --python-exit-code 3 --python $S/far.py -- $ALL > $O/log-far.txt 2>&1; grep -hE '^ok|Error|line [0-9]+, in' $O/log-far.txt | tail -5
$B -t 8 --python-exit-code 3 --python $S/pack.py -- $ALL > $O/log-pack.txt 2>&1; grep -hE '^ok|kB|Error|line [0-9]+, in' $O/log-pack.txt | tail -5
$B -t 8 --python-exit-code 3 --python $S/packdrv.py > $O/log-packdrv.txt 2>&1; grep -hE '^ok|kB|Error|line [0-9]+, in' $O/log-packdrv.txt | tail -5
