#!/bin/sh
# Adds the "sunrise" scene to Rattle's ray-tracer demo. Run inside ghcr.io/rattle-tools/rattle:dev.
# $1 = path to sunrise.rs
set -e
S=/opt/rattle/rattle/examples/ray_tracer/scenes/src
cp "$1" $S/sunrise.rs
grep -q "mod sunrise;" $S/lib.rt || sed -i 's/^mod stairs;/mod stairs;\nmod sunrise;/' $S/lib.rt
grep -q '"sunrise" =>' $S/lib.rt || sed -i 's/^\( *\)_ => None,/\1"sunrise" => Some(sunrise::scene(width, height)),\n\1_ => None,/' $S/lib.rt
grep -n "sunrise" $S/lib.rt
