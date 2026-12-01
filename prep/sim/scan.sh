for T in 0.80 0.90 1.00 1.10; do ./go params.txt eq $T 7 1500000 eq_$T; done &
for T in 0.85 0.95 1.05 1.20; do ./go params.txt eq $T 9 1500000 eq_$T; done &
wait
