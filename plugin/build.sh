#!/bin/sh
# Packages the Koha plugin as a .kpz (a zip of the Koha/ tree) in ../dist/.
set -eu
cd "$(dirname "$0")"
VERSION=$(sed -n "s/^our \$VERSION *= *'\(.*\)';/\1/p" Koha/Plugin/Com/LightwaveLibrary/DashboardPlus.pm)
mkdir -p ../dist
OUT="../dist/koha-plugin-dashboardplus-$VERSION.kpz"
rm -f "$OUT"
zip -rq "$OUT" Koha -x '*.DS_Store'
echo "Built $OUT"
