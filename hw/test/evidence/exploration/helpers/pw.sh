#!/bin/bash
# wrapper: run playwright-cli and append command + output to a log
LOG=/workspace/plans/supporttriage/test/evidence/exploration/cli-log.txt
cd /workspace/plans/supporttriage/test/evidence/exploration
{ echo "\$ playwright-cli $*"; } >> "$LOG"
out=$(playwright-cli "$@" 2>&1); rc=$?
echo "$out" | head -c 6000 >> "$LOG"; echo >> "$LOG"
echo "$out"
exit $rc
