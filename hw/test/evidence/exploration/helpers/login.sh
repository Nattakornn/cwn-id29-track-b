#!/bin/bash
# usage: d01-login.sh <session> <user>  -> opens session (if needed) and logs in via UI
P=$(dirname "$0")/pw.sh; S=$1; U=$2
$P -s=$S open --browser=chromium http://127.0.0.1:3431/login >/dev/null 2>&1 || $P -s=$S goto http://127.0.0.1:3431/login >/dev/null
$P -s=$S fill '[data-testid=login-username]' "$U" >/dev/null
$P -s=$S fill '[data-testid=login-password]' 'Hw-test-pass' >/dev/null
$P -s=$S click '[data-testid=login-submit]' >/dev/null
sleep 1.5
$P -s=$S eval "location.pathname" | sed -n 2p
