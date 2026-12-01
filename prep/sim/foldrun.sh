for s in 11 12 13 14; do ./go params.txt fold 0.95 $s 5000000 f95_$s 1.6 500; done &
for s in 21 22 23 24; do ./go params.txt fold 0.95 $s 5000000 f95_$s 1.6 500; done &
wait
