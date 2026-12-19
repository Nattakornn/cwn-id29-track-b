#!/usr/bin/env bash
# Run on the rented node after activating the vLLM environment.
# Usage: ADAPTER_DIR=/path/to/adapter ./start_c3.sh [c1|c2|c3|stop]
# Provision /etc/nginx/hw_api_key.conf privately with: set $ai_key "<AI_API_KEY>";
# Keep that file outside the repository. NGINX stays up across mode changes.
set -euo pipefail
umask 077

mode=${1:-c3}
case "$mode" in
    c1) ports=(8001); seqs=1; config=nginx_c1.conf ;;
    c2) ports=(8001); seqs=256; config=nginx_c2.conf ;;
    c3) ports=(8001 8002); seqs=256; config=nginx.conf ;;
    stop) ;;
    *) echo "Usage: $0 [c1|c2|c3|stop]" >&2; exit 2 ;;
esac

run=/run/supporttriage
results=/root/hw/results/serving
train=/root/hw/results/train
active="$run/nginx.conf"
key_file=/etc/nginx/hw_api_key.conf
mkdir -p "$run"
exec 9>"$run/serve.lock"
flock -n 9 || { echo 'Another serving operation is in progress' >&2; exit 1; }

# Each PID is also the session/process group ID. Never pkill unrelated GPU jobs.
stop_replica() {
    local file="$run/vllm_$1.pid" pid deadline
    [[ -s "$file" ]] || return 0
    read -r pid < "$file"
    [[ "$pid" =~ ^[1-9][0-9]+$ ]] || return 1
    if kill -0 -- "-$pid" 2>/dev/null; then
        kill -TERM -- "-$pid" 2>/dev/null || true
        deadline=$((SECONDS + 30))
        while kill -0 -- "-$pid" 2>/dev/null; do
            if (( SECONDS >= deadline )); then
                kill -KILL -- "-$pid" 2>/dev/null || true
                break
            fi
            sleep 1
        done
    fi
    rm -f "$file"
}

nginx_running() {
    local pid
    [[ -s "$run/nginx.pid" ]] && read -r pid < "$run/nginx.pid" &&
        [[ "$pid" =~ ^[1-9][0-9]*$ ]] && kill -0 "$pid" 2>/dev/null
}

if [[ "$mode" == stop ]]; then
    if nginx_running; then nginx -s quit -c "$active"; fi
    stop_replica 8002
    stop_replica 8001
    exit 0
fi

for tool in vllm nginx python3 curl setsid nohup; do
    command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }
done
[[ -s "$key_file" ]] || { echo "Provision $key_file before starting" >&2; exit 1; }
timeout=${START_TIMEOUT:-1200}
[[ "$timeout" =~ ^[1-9][0-9]*$ ]] || { echo 'Invalid START_TIMEOUT' >&2; exit 2; }
ADAPTER_DIR=${ADAPTER_DIR:-"$train/weights/adapter"}
if [[ ! -d "$ADAPTER_DIR" && "$ADAPTER_DIR" == "$train/weights/adapter" ]]; then
    ADAPTER_DIR="$train/weights"
fi
ADAPTER_DIR=$(cd "$ADAPTER_DIR" && pwd -P)
rank=$(python3 - "${TRAIN_CONFIG:-$train/train-config.json}" "$ADAPTER_DIR" <<'PY'
import json, pathlib, sys
config, adapter = map(pathlib.Path, sys.argv[1:])
rank = json.loads(config.read_text())["lora_rank"]
if type(rank) is not int or rank <= 0:
    sys.exit("train-config.json requires a positive integer lora_rank")
if json.loads((adapter / "adapter_config.json").read_text())["r"] != rank:
    sys.exit("Adapter rank does not match train-config.json")
print(rank)
PY
)

# Save the exact configuration used in this mode. Only the stable master config
# changes on reload, so the access and error logs remain open and append-only.
render_nginx() {
    cat <<'NGINX'
worker_processes auto;
worker_rlimit_nofile 65535;
pid /run/supporttriage/nginx.pid;
error_log /root/hw/results/serving/nginx_error.log warn;
events { worker_connections 4096; }
http {
    log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-29b-axq9g1';
    access_log /root/hw/results/serving/nginx_access.log hw;
    upstream vllm_pool {
        zone vllm_pool 64k;
        least_conn;
NGINX
    local port
    for port in "${ports[@]}"; do
        printf '        server 127.0.0.1:%s max_fails=1 fail_timeout=30s;\n' "$port"
    done
    cat <<'NGINX'
    }
    server {
        listen 8080;
        client_max_body_size 32m;
        include /etc/nginx/hw_api_key.conf;
        location / {
            if ($http_authorization != "Bearer $ai_key") { return 401; }
            proxy_pass http://vllm_pool;
            proxy_http_version 1.1;
            proxy_set_header Connection "";
            proxy_set_header Authorization "";
            proxy_set_header X-Request-Id $request_id;
            proxy_buffering off;
            proxy_cache off;
            proxy_read_timeout 60s;
            proxy_next_upstream error timeout non_idempotent;
            add_header X-Request-Id $request_id always;
            add_header X-Upstream $upstream_addr always;
        }
    }
}
NGINX
}

mkdir -p "$results"
render_nginx > "$run/next.conf"
nginx -t -c "$run/next.conf"
stop_replica 8002
stop_replica 8001

started=()
cleanup() {
    local port
    for port in "${started[@]}"; do stop_replica "$port"; done
}
trap cleanup EXIT
trap 'exit 130' INT TERM
unset VLLM_API_KEY
for port in "${ports[@]}"; do
    gpu=$((port - 8001))
    CUDA_VISIBLE_DEVICES="$gpu" setsid nohup vllm serve Qwen/Qwen3-4B-Instruct-2507 \
        --host 127.0.0.1 --port "$port" --served-model-name baseline \
        --enable-lora --lora-modules "trained=$ADAPTER_DIR" --max-lora-rank "$rank" \
        --max-logprobs 5 --max-num-seqs "$seqs" --gpu-memory-utilization 0.90 \
        --max-model-len 4096 9>&- </dev/null >>"$results/vllm_$port.log" 2>&1 &
    echo "$!" > "$run/vllm_$port.pid"
    started+=("$port")
done

deadline=$((SECONDS + timeout))
while :; do
    ready=1
    for port in "${ports[@]}"; do
        if ! kill -0 "$(<"$run/vllm_$port.pid")" 2>/dev/null; then
            echo "vLLM exited. See $results/vllm_$port.log" >&2
            exit 1
        fi
        code=$(curl -s --noproxy '*' --max-time 3 -o /dev/null -w '%{http_code}' \
            "http://127.0.0.1:$port/health" || true)
        [[ "$code" == 200 ]] || ready=0
    done
    (( ready )) && break
    (( SECONDS < deadline )) || { echo "vLLM startup timed out. See $results/vllm_*.log" >&2; exit 1; }
    sleep 2
done

cp "$run/next.conf" "$results/$config"
mv "$run/next.conf" "$active"
if nginx_running; then
    nginx -s reload -c "$active" 9>&-
else
    nginx -c "$active" 9>&-
fi

# Check the authenticated proxy after the asynchronous reload. Keep secrets
# out of process arguments and verify the new pool actually serves every port.
python3 - "$key_file" "${ports[@]}" <<'PY'
import http.client, os, pathlib, re, sys, time
key = os.environ.get("AI_API_KEY")
if not key:
    match = re.search(r'^\s*set\s+\$ai_key\s+"([^"\r\n]+)"\s*;', pathlib.Path(sys.argv[1]).read_text(), re.M)
    if not match:
        sys.exit("Set AI_API_KEY to match the NGINX include")
    key = match[1]
expected = {"127.0.0.1:" + port for port in sys.argv[2:]}
seen = set()
deadline = time.monotonic() + 30
while time.monotonic() < deadline:
    conn = http.client.HTTPConnection("127.0.0.1", 8080, timeout=2)
    try:
        conn.request("GET", "/health", headers={"Authorization": "Bearer " + key})
        response = conn.getresponse()
        if response.status == 200:
            seen.add(response.getheader("X-Upstream"))
            if expected <= seen:
                break
    except (OSError, http.client.HTTPException):
        pass
    finally:
        conn.close()
    time.sleep(0.25)
else:
    sys.exit("NGINX /health failed for " + ", ".join(sorted(expected - seen)))
PY
trap - EXIT INT TERM
echo "$mode ready on :8080 (vLLM ports ${ports[*]}, max-num-seqs=$seqs, LoRA rank=$rank)"
