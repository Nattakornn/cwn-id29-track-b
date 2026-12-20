#!/bin/bash
# usage: d01-rows.sh <session>  -> goto /results and dump result-row attributes
P=$(dirname "$0")/pw.sh; S=$1
$P -s=$S goto http://127.0.0.1:3431/results >/dev/null
$P -s=$S eval "location.pathname + '\n' + [...document.querySelectorAll('[data-testid=result-row]')].map(r=>['item','unit','urgent','status','original-status','seq','attempts','upstream'].map(k=>k+'='+r.getAttribute('data-'+k)).join(' ')+' override='+(r.querySelector('[data-testid=override-open]')?'Y':'N')+' | '+r.innerText.replace(/\s+/g,' ').slice(0,90)).join('\n')" --raw
