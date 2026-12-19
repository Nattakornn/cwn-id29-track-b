#!/usr/bin/env bash
# Stop only this launcher's process groups and any detached, marked EngineCore.
set -euo pipefail
umask 077
usage() { echo "Usage: $0 [--keep-nginx|--dry-run]"; }
(( $# <= 1 )) || { usage >&2; exit 2; }
case "${1:-}" in
    -h|--help) usage; exit 0 ;;
    --dry-run) echo 'Would stop SupportTriage NGINX, vLLM groups and stale VLLM::EngineCore, then wait for GPU 0 and 1.'; exit 0 ;;
    ""|--keep-nginx) ;;
    *) usage >&2; exit 2 ;;
esac
timeout=${STOP_TIMEOUT:-90}
idle=${GPU_IDLE_MIB:-512}
[[ $timeout =~ ^[1-9][0-9]*$ && $idle =~ ^(0|[1-9][0-9]*)$ ]] || {
    echo 'Invalid STOP_TIMEOUT or GPU_IDLE_MIB' >&2; exit 2;
}
run=/run/supporttriage
mkdir -p "$run"
exec 9>"$run/serve.lock"
flock -n 9 || { echo 'Another serving operation is in progress' >&2; exit 1; }

# setsid makes the PID a group ID. Refuse a reused PID from another service.
groups=()
for port in 8002 8001; do
    file="$run/vllm_$port.pid"
    [[ -s "$file" ]] || continue
    read -r pid < "$file"
    [[ $pid =~ ^[1-9][0-9]+$ ]] || { echo "Invalid PID in $file" >&2; exit 1; }
    if kill -0 -- "-$pid" 2>/dev/null; then
        args=$(ps -ww -p "$pid" -o args= || true)
        if [[ -n $args && $args != *"<defunct>"* && $args != VLLM::* &&
              ! ( $args == *"vllm serve "* && " $args " == *" --port $port "* ) ]]; then
            echo "Refusing to stop unexpected PID $pid in $file" >&2
            exit 1
        fi
        groups+=("$pid")
    fi
done

if [[ ${1:-} != --keep-nginx && -s $run/nginx.pid ]]; then
    read -r master < "$run/nginx.pid"
    [[ $master =~ ^[1-9][0-9]*$ ]] || exit 1
    if kill -0 "$master" 2>/dev/null; then
        [[ $(ps -ww -p "$master" -o args=) == "nginx: master process "*" -c $run/nginx.conf"* ]] ||
            { echo 'Unexpected NGINX PID' >&2; exit 1; }
        kill -QUIT "$master"
    else
        rm -f "$run/nginx.pid"
    fi
fi

marked_cores() {
    local pid
    # A worker can start a new session, so killing the group alone is insufficient.
    while read -r pid; do
        if grep -zFxq 'SUPPORTTRIAGE_POOL=hw-29b-axq9g1' "/proc/$pid/environ" 2>/dev/null; then
            echo "$pid"
        fi
    done < <(pgrep -f '^VLLM::EngineCore' || true)
}

signal_pool() {
    local sig=$1 group pid
    for group in "${groups[@]}"; do
        kill "-$sig" -- "-$group" 2>/dev/null || true
    done
    while read -r pid; do
        kill "-$sig" "$pid" 2>/dev/null || true
    done < <(marked_cores)
}

signal_pool TERM
deadline=$((SECONDS + timeout))
force_at=$((SECONDS + 10))
while :; do
    if (( SECONDS >= force_at )); then
        signal_pool KILL
        force_at=$((deadline + 1))
    fi
    busy=0
    for group in "${groups[@]}"; do
        # A container's PID 1 may leave zombies that hold no GPU resources.
        if pgrep -g "$group" -r R,S,D,T,t,I,W >/dev/null; then busy=1; fi
    done
    if [[ -n $(marked_cores) ]]; then busy=1; fi
    if [[ ${1:-} != --keep-nginx && -s $run/nginx.pid ]]; then busy=1; fi
    jobs=$(nvidia-smi -i 0,1 --query-compute-apps=pid --format=csv,noheader,nounits)
    memory=$(nvidia-smi -i 0,1 --query-gpu=memory.used --format=csv,noheader,nounits)
    if [[ $busy == 0 && -z ${jobs//[[:space:]]/} ]] &&
        awk -v limit="$idle" 'NF != 1 || $1 !~ /^[0-9]+$/ || $1 > limit {bad=1}
                              END {exit (bad || NR != 2)}' <<< "$memory"; then
        rm -f "$run/vllm_8001.pid" "$run/vllm_8002.pid"
        echo "GPU 0 and 1 idle (no compute processes, <= $idle MiB each)."
        exit 0
    fi
    if (( SECONDS >= deadline )); then
        echo 'Shutdown timed out. Check the serving PIDs and nvidia-smi before restarting.' >&2
        nvidia-smi >&2
        exit 1
    fi
    sleep 1
done
