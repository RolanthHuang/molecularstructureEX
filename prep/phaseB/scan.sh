#!/bin/bash
# id T
cd /home/claude/phaseB && ./go $1.params eq $2 7 3000000 scan/$1_$2 >/dev/null
