for s in 31 32 33 34; do ./go params.txt fold 0.88 $s 2500000 f88_$s 1.6 500; done &
for s in 41 42 43 44; do ./go params.txt fold 0.84 $s 2500000 f84_$s 1.6 500; done &
wait
