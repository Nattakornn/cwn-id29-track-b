#!/bin/bash
# usage: d01-submit.sh <session> <urgent:0|1> <text-with-newlines>
P=$(dirname "$0")/pw.sh; S=$1; URG=$2; TXT=$3
$P -s=$S goto http://127.0.0.1:3431/submit >/dev/null
$P -s=$S fill '[data-testid=submit-text]' "$TXT" >/dev/null
if [ "$URG" = 1 ]; then $P -s=$S check '[data-testid=submit-urgent]' >/dev/null; fi
$P -s=$S click '[data-testid=submit-send]' >/dev/null
sleep 1.2
$P -s=$S eval "location.pathname + ' | error=' + (document.querySelector('[data-testid=submit-error]')?.innerText ?? '-') + ' | msg=' + document.querySelector('main').innerText.split('\n').filter(l=>l.includes('รับงานแล้ว')).join(' / ')" --raw
echo
