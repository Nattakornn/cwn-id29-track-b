#!/usr/bin/env bash
# Keep the original launcher as the single source of vLLM options and PID files.
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
usage() { echo "Usage: $0 <c1|c2|c3> [--dry-run]"; }
case "${1:-}" in
    c1) config=nginx_c1.conf; ports=8001; seqs=1 ;;
    c2) config=nginx_c2.conf; ports=8001; seqs=256 ;;
    c3) config=nginx.conf; ports='8001 8002'; seqs=256 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
esac
(( $# <= 2 )) || { usage >&2; exit 2; }
train=/root/hw/results/train
if [[ -z ${ADAPTER_DIR:-} ]]; then
    ADAPTER_DIR="$train/adapter"
    if [[ ! -d "$ADAPTER_DIR" && -d "$train/weights/adapter" ]]; then
        ADAPTER_DIR="$train/weights/adapter"
    elif [[ ! -d "$ADAPTER_DIR" && -f "$train/weights/adapter_config.json" ]]; then
        ADAPTER_DIR="$train/weights"
    fi
fi
export ADAPTER_DIR
export TRAIN_CONFIG=${TRAIN_CONFIG:-"$train/train-config.json"}
# An inherited marker identifies detached EngineCore processes even after PID loss.
export SUPPORTTRIAGE_POOL=hw-29b-axq9g1 SPT_NOENV=1
case "${2:-}" in
    --dry-run)
        echo "$1: start_c3.sh $1, $config, ports $ports, --max-num-seqs $seqs, trained=$ADAPTER_DIR"
        exit 0 ;;
    -h|--help) usage; exit 0 ;;
    "") ;;
    *) usage >&2; exit 2 ;;
esac
for tool in vllm nginx python3 curl setsid nohup flock nvidia-smi; do
    command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }
done
for file in "$TRAIN_CONFIG" "$ADAPTER_DIR/adapter_config.json" /etc/nginx/hw_api_key.conf; do
    [[ -s "$file" ]] || { echo "Missing $file" >&2; exit 1; }
done
umask 077
mkdir -p /run/supporttriage /root/hw/results/serving
nginx -t -c "$here/$config"
"$here/stop_all.sh" --keep-nginx
exec "$here/start_c3.sh" "$1"
