#!/bin/bash
: "${APEX_WORK:?see blender/README.md}"; : "${APEX_HOST:?see blender/README.md}"
# car.sh <car id> [quick] : builds near, middle and far, packs them for the game and makes all pictures of one car. quick: small pictures, no real-time pair
cd $APEX_WORK/fleet; c=$1; [ -f src/cars/$c.py ] || { echo "no src/cars/$c.py"; exit 1; }
W=1920; N=72; [ "$2" = quick ] && W=960 && N=24; P=$(CAR=$c ../.venv/bin/python -c "import sys; sys.path.insert(0,'src'); from params import SPEC; print(SPEC['colour'], SPEC['colour'][1:])"); read H X <<< "$P"
TAIL=400 ./d.sh $c near mid far > out/$c.log 2>&1; grep TRIANGLES out/$c.log | cut -c1-120; [ $(grep -c TRIANGLES out/$c.log) = 3 ] || { tail -5 out/$c.log; exit 1; }
R="rt ${c}_rt front34=/rt/car.html?car=$c&cam=front34&paint=$X rear34=/rt/car.html?car=$c&cam=rear34&paint=$X"; [ "$2" = quick ] && R=""
./j.sh $c $c "src/export.py near mid far" "src/scene.py w=$W spp=$N tag=${c}_ shots=front34@$H,rear34@white,side@dark,chase@$H,lamp@$H,wheel@white" "src/scene.py w=$W spp=8 mode=zebra tag=${c}_zebra_ shots=front34,rear34" "src/scene.py w=$W spp=$N lod=mid tag=${c}_mid_ shots=front34@$H,rear34@white" "src/scene.py w=$W spp=$N lod=far tag=${c}_far_ shots=front34@$H,rear34@white" ${R:+"$R"}
until ssh -o BatchMode=yes $APEX_HOST "grep -q '^DONE' ~/apex-render/fleet/out/job_$c.log"; do sleep 8; done; TAIL=40 ./g.sh $c 2
S=../shots/fleet; mkdir -p $S; for l in near mid far; do [ -f out/${c}_$l.glb ] || { echo "missing $l"; exit 1; }; done; cp out/${c}_*.png $S/ 2>/dev/null; for f in out/${c}_rt/*.jpg; do [ -f $f ] && cp $f $S/${c}_rt_$(basename $f); done
../one.sh pack/node_modules/.bin/tsx pack/packFleet.ts out pack/out $c | tee out/pack_$c.log | cut -c1-600; ls -la pack/out/$c.glb $S/${c}_*
