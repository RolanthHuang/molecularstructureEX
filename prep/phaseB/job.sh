#!/bin/bash
cd /home/claude/phaseB
case $1 in
 eq) ./go $2.params eq $3 $4 $5 $6 >/dev/null ;;
 fold) ./go top7/params.txt fold $2 $3 8000000 t7/fold_$3 1.6 500 >> t7/fold.log ;;
esac
