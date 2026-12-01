#!/bin/bash
cd /home/claude/phaseB
while pgrep -f "xargs -P2 -L1 ./job.sh" >/dev/null; do sleep 15; done
xargs -P2 -L1 ./fptjob.sh < fpt_jobs.txt
