#!/bin/bash
cd /home/claude/phaseB && ./go $1.params fpt $2 $3 12000000 $1 1.6 0.75 >> fpt/fpt.log
