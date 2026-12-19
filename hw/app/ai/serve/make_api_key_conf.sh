#!/usr/bin/env bash
# Provision only on the rented host. Never print the token or pass it as argv.
set +x
set -euo pipefail
umask 077
target=/etc/nginx/hw_api_key.conf
case "${1:-}" in
    -h|--help) echo "Usage: $0 [--dry-run] (reads AI_API_KEY from the environment)"; exit 0 ;;
    ""|--dry-run) ;;
    *) echo "Usage: $0 [--dry-run]" >&2; exit 2 ;;
esac
(( $# <= 1 )) || exit 2
if [[ ! ${AI_API_KEY:-} =~ ^[a-zA-Z0-9._~+/-]+=*$ ]]; then
    echo 'Set AI_API_KEY to a nonempty Bearer token (e.g. random hex).' >&2
    exit 2
fi
if [[ ${1:-} == --dry-run ]]; then
    echo "Valid token. Would install $target (0600)."
    exit 0
fi
tmp=$(mktemp "$target.XXXXXX")
trap 'rm -f -- "$tmp"' EXIT
printf "set \$ai_key \"%s\";\n" "$AI_API_KEY" > "$tmp"
mv -fT -- "$tmp" "$target"
echo "Installed $target (0600). Start or reload the serving pool to apply."
