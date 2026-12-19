# SupportTriage live evidence

Use Python 3.11, Git and the NVIDIA driver on the rental. Use Node 20+, OpenSSH,
ffmpeg (libx264 and ffprobe) and Playwright on the operator's machine.
All times shown are UTC. Synchronize both clocks before starting.

## 1. Rental terminal

Start the official recorder separately as required by the assignment. Keep this
agent running across phases. It only reads files and listens on loopback.

```bash
cd ~/hw/app
export NONCE=axq9g1jdl41z
python3 ai/gpu_agent.py --help
python3 ai/gpu_agent.py --dry-run
python3 ai/gpu_agent.py
```

The CPU check prints one snapshot with an empty GPU list. Defaults are
`HW_DIR=~/hw`, `PHASE_FILE=$HW_DIR/PHASE`, `RESULTS_DIR=$HW_DIR/results`,
`HIDDEN_DIR=$HW_DIR/hidden_eval`, `MANIFEST=$HIDDEN_DIR/manifest.csv`,
`EVIDENCE_DIR=~/evidence`, `AGENT_PORT=9100`. If the hidden manifest is
missing the agent tries `quality/manifest.csv` under RESULTS_DIR. Set
`EVAL_TOTAL` to override the denominator. Unknown totals display as ?.
The train and validation curves use every completed CSV row. The eval panel
counts completed JSON records per model, including failures, and groups them
by the final x_upstream. An unfinished JSON line is ignored.

## 2. Local tunnel and dashboard

Set SSH_HOST (user@host) and SSH_PORT from the rental in each local shell.
Verify its host key and configure key-based login before capture. Keep this
tunnel open in its own terminal.

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:9100:127.0.0.1:9100 -p "$SSH_PORT" "$SSH_HOST"
```

From the local app/dashboard folder in another terminal run

```bash
npm install
npx playwright install --with-deps chromium
node server.mjs
```

Open http://127.0.0.1:9200/ at 1280×720. Check both GPU rows, phase, nonce
and evidence commit. The page polls /agent every two seconds. The server
holds only the latest masked PNG in memory at /vast.png until it exits.
The first image arrives when capture starts. For custom ports use
`node server.mjs --port 9200 --agent-port 9100` and match DASHBOARD_URL
and the tunnel accordingly.

## 3. Capture from local app/dashboard

Set VAST_STORAGE_STATE to your own authenticated Playwright storage-state
file outside the repository. Keep it private (mode 600). Never commit it.
Use the same local environment for backcheck.

```bash
export NONCE=axq9g1jdl41z STUDENT_TAG=hw-29b-axq9g1
chmod 600 "$VAST_STORAGE_STATE"
node capture.mjs --host "$SSH_HOST" --port "$SSH_PORT" --storage-state "$VAST_STORAGE_STATE" --phase train
# Stop with Ctrl+C when train ends. Restart for each eval interval.
node capture.mjs --host "$SSH_HOST" --port "$SSH_PORT" --storage-state "$VAST_STORAGE_STATE" --phase eval
```

Set the rental PHASE file to the corresponding phase before each command.
Capture requires LIVE and matching phase. Check the first frame for a readable
tag, GPU count, uptime and hourly rate and confirm private fields are blurred.
JPEG quality 70 frames upload immediately every 20 seconds, resuming numbering
up to 180 per phase. FRAMES_DIR is relative to the remote home directory.
Keep its default for recorder discovery. Before teardown run on the rental

```bash
cd ~/evidence/evidence/live/timelapse
for phase in train eval; do
  ffmpeg -framerate 1 -i "frames/${phase}_%04d.jpg" -vf scale=1280:-2 -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p "$phase.mp4"
done
```

## 4. Backcheck after deletion

Within 60 minutes of deletion, with the tagged charge visible on Billing and
Instances empty, run locally from app/dashboard. Set LIVE_DIR to the existing
evidence/live directory of your local evidence-live checkout.

```bash
node backcheck.mjs --state "$VAST_STORAGE_STATE" --nonce "$NONCE" --out "$LIVE_DIR/vast_backcheck.mp4"
```

Use `--billing` for a filtered cloud.vast.ai Billing URL and `--empty` for
a CSS selector unique to the empty-state notice if its wording differs.
The recorder displays masked screenshots in one continuous Playwright video
with a UTC clock and nonce. It holds the last masked frame during navigation.
It checks duration (≤60 s) and size (≤10 MB) before writing a new MP4.
Review the video before publication. Verify charge start, end, amount and tag,
empty Instances and masking of email, balance and API keys. Selectors depend
on the current Vast UI. Re-record to a fresh path if needed.
