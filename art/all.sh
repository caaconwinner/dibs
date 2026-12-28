cd /home/claude/r3d
R(){ python3 street.py "$@" 2>&1 | grep -iE "error|line |Trace" | grep -v CUEW; echo "$(date +%T) done $*"; }
R --w 2880 --h 640 --at 1.75,0,.66 --lens 29 --spp 48 --th .05 --out f_hero.png
H="--at 0,0,.60 --cam .3,5,1.05 --lens 56 --f 1.3 --w 1280 --h 860 --spp 52 --th .05"
R --mode wait $H --out f_wait.png
R --mode back $H --out f_back.png
R --mode bond $H --out f_bond.png
python3 icon.py 512 90 f_icon.png >/dev/null 2>&1; echo icon
R --w 1200 --h 560 --at .38,0,.66 --cam .5,5,1.0 --lens 44 --f 1.3 --spp 48 --th .05 --out f_phone.png
