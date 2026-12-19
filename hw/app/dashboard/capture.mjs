// Node 20+, playwright + Chromium. Run locally only. See --help.
import { parseArgs, promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { realpath, stat, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const run = promisify(execFile);
const folder = process.env.FRAMES_DIR || 'evidence/evidence/live/timelapse/frames';
const viewport = { width: 1280, height: 720 };
const env = process.env;

async function settings() {
  const string = { type: 'string' };
  const { values: args } = parseArgs({ options: {
    host: string, port: string, 'storage-state': string, phase: string,
    dashboard: string, selector: string, help: { type: 'boolean' }
  } });
  if (args.help) {
    console.log(`node dashboard/capture.mjs --host root@HOST --port PORT --storage-state PATH --phase train|eval
Environment: SSH_HOST, SSH_PORT (22), VAST_STORAGE_STATE, PHASE_PREFIX
Optional: FRAMES_DIR (remote directory relative to home)
          --dashboard DASHBOARD_URL (http://127.0.0.1:9200/)
          --selector VAST_SELECTOR (img#vast or img[data-vast])
Start the local dashboard and SSH tunnel first. Use Ctrl+C at phase end.
Resumes numbering from remote frames. Requires key-based SSH and a known host.`);
    return;
  }
  if (!folder.split('/').every(part => /^[\w.-]+$/.test(part) && part !== '..'))
    throw Error('Invalid relative FRAMES_DIR');
  const host = args.host ?? env.SSH_HOST;
  const port = args.port ?? env.SSH_PORT ?? '22';
  const phase = args.phase ?? env.PHASE_PREFIX ?? env.PHASE;
  const path = args['storage-state'] ?? env.VAST_STORAGE_STATE ?? env.STORAGE_STATE;
  const dashboard = new URL(args.dashboard ?? env.DASHBOARD_URL ?? 'http://127.0.0.1:9200/');
  if (!host || !/^(?:[\w][\w.-]*@)?[\w][\w.-]*$/.test(host) ||
      !/^\d+$/.test(port) || +port < 1 || +port > 65535 ||
      !['train', 'eval'].includes(phase) || !path) throw Error('Invalid capture arguments. See --help.');
  if (!['localhost','127.0.0.1','[::1]'].includes(dashboard.hostname) ||
      !['http:', 'https:'].includes(dashboard.protocol)) throw Error('Use a local dashboard.');
  const storageState = await externalState(path);
  return { host, port, phase, storageState, dashboard: dashboard.href,
    selector: args.selector ?? env.VAST_SELECTOR ?? 'img#vast, img[data-vast]' };
}

export async function externalState(path) {
  const app = fileURLToPath(new URL('../', import.meta.url));
  const root = await run('git', ['-C', app, 'rev-parse', '--show-toplevel'])
    .then(r => r.stdout.trim(), () => dirname(resolve(app)));
  const storageState = await realpath(path);
  const repo = await realpath(root);
  if ([resolve(path), storageState].some(p => p.startsWith(repo + sep)) ||
      !(await stat(storageState)).isFile()) throw Error('Storage state must be a file outside the repository.');
  return storageState;
}

async function instances(page) {
  const tag = env.STUDENT_TAG || 'hw-29b-axq9g1';
  await page.getByText(tag, { exact: false }).first().waitFor({ timeout: 15000 });
  if (!/^https:\/\/cloud\.vast\.ai\/instances\/?([?#]|$)/.test(page.url()))
    throw Error('Expected the Vast.ai Instances page.');
  return maskedScreenshot(page);
}

export async function maskedScreenshot(page, billingTag = '') {
  // Apply to each capture, including text split across inline elements.
  await page.evaluate(tag => {
    document.querySelectorAll('[data-private-vast]').forEach(el => el.removeAttribute('data-private-vast'));
    const privateText = /\S+@\S+|balance|credits?\b|api[ _-]?key|\b[a-z0-9_-]{32,}\b/i;
    const money = /[$€£]\s*\d|\d[\d,.]*\s*USD/i;
    const rate = /(?:\/|per)\s*(?:h(?:r|our)?s?)\b|hourly/i;
    for (const el of document.querySelectorAll('body *')) {
      if (!el.getClientRects().length) continue;
      const own = Array.from(el.childNodes, n => n.nodeType === 3 ? n.textContent : '').join('');
      const label = [own, el.title, el.getAttribute('aria-label')].join(' ');
      const parent = el.parentElement;
      const nearby = parent?.innerText ?? '';
      const row = el.closest('tr,[role="row"],[data-rowindex],.MuiDataGrid-row');
      const charge = tag && (row?.innerText.includes(tag) || (nearby.length < 250 && nearby.includes(tag))) &&
        !/balance|credits?/i.test(nearby);
      const split = el.childElementCount && el.innerText?.length < 100 &&
        /\S+@\S+|\b[a-z0-9_-]{32,}\b/i.test(el.innerText);
      if (split || privateText.test(label) || (!charge && money.test(own) && !rate.test(own) &&
          !(nearby.length < 50 && rate.test(nearby)))) {
        const group = parent !== document.body && !parent?.innerText.includes(tag || 'hw-') && /balance|credits?\b|api[ _-]?key/i.test(label) && nearby.length < 180;
        (group && parent ? parent : el).setAttribute('data-private-vast', '');
      }
    }
  }, billingTag);
  return page.screenshot({ type: 'png', animations: 'disabled', timeout: 4000,
    style: `[data-private-vast], input, textarea, iframe, [class*="balance" i],
      [class*="email" i], [class*="api-key" i], [data-testid*="balance" i],
      [href^="mailto:"] { filter: blur(14px) !important; opacity: 0.08 !important; }
      .osano-cm-window, .osano-cm-dialog, [class*="osano-cm"] { display: none !important; }` });
}

async function capture(config) {
  const { host, port, phase, dashboard, storageState, selector } = config;
  const { chromium } = await import('playwright');
  const ssh = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', '-o', 'StrictHostKeyChecking=yes'];
  const { stdout } = await run('ssh', [...ssh, '-p', port, host,
    `mkdir -p ~/${folder} && cd ~/${folder} && printf '%s\\n' ${phase}_*.jpg`], { timeout: 10000 });
  let next = 1;
  for (const name of stdout.split('\n')) {
    const match = name.match(/^(train|eval)_(\d{4})\.jpg$/);
    if (match && match[1] === phase) next = Math.max(next, Number(match[2]) + 1);
  }
  if (next > 180) throw Error('Phase already has 180 frames.');
  const browser = await chromium.launch({ handleSIGINT: false, handleSIGTERM: false });
  const stop = new AbortController();
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop.abort());
  let dir;
  const pending = new Set();
  try {
    dir = await mkdtemp(join(tmpdir(), 'triage-'));
    const vast = await browser.newPage({ viewport, storageState });
    const panel = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    await Promise.all([vast.goto('https://cloud.vast.ai/instances/', { waitUntil: 'domcontentloaded' }),
      panel.goto(dashboard, { waitUntil: 'domcontentloaded' })]);
    const image = panel.locator(selector).first();
    await image.waitFor({ state: 'attached', timeout: 10000 });
    let due = performance.now();
    for (; next <= 180 && !stop.signal.aborted; next++) {
      await sleep(Math.max(0, due - performance.now()), undefined, { signal: stop.signal })
        .catch(e => { if (e.name !== 'AbortError') throw e; });
      if (stop.signal.aborted) break;
      const png = await instances(vast);
      const saved = await fetch(new URL('/vast.png', dashboard), {
        method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png,
        signal: AbortSignal.timeout(3000)
      });
      if (!saved.ok) throw Error('Cannot update Vast image');
      await panel.waitForFunction(expected => document.body.dataset.phase === expected &&
        document.querySelector('#status')?.dataset.live === 'yes', phase, { timeout: 10000 });
      await image.evaluate(async (img, data) => {
        img.removeAttribute('srcset');
        img.src = 'data:image/png;base64,' + data;
        await img.decode();
        if (!img.getBoundingClientRect().width) throw Error('Vast image hidden');
      }, png.toString('base64'));
      const frame = await panel.screenshot({ type: 'jpeg', quality: 70, timeout: 5000 });
      if (frame.length > 150000) throw Error('Frame exceeds 150 KB. Reduce dashboard detail.');
      const name = phase + '_' + String(next).padStart(4, '0') + '.jpg';
      const file = join(dir, name);
      await writeFile(file, frame, { mode: 0o600 });
      // Keep the next screenshot on schedule even during an SCP retry.
      const upload = async () => {
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            await run('scp', [...ssh, '-P', port, file, host + ':~/' + folder + '/' + name],
              { timeout: 15000 });
            console.log(new Date().toISOString(), name, frame.length, 'bytes uploaded');
            return;
          } catch {
            if (attempt === 3) throw Error('Upload failed for ' + name);
          }
        }
      };
      const job = upload().catch(e => {
        console.error(e.message);
        process.exitCode = 1;
        stop.abort();
      }).finally(() => pending.delete(job));
      pending.add(job);
      due = next === 1 || due < performance.now() - 5000 ? performance.now() + 20000 : due + 20000;
    }
  } finally {
    await Promise.allSettled(pending);
    await browser.close();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) try {
  const config = await settings();
  if (config) await capture(config);
} catch (e) {
  // Storage-state parser errors can contain excerpts of credentials.
  console.error(e.message.includes('storageState') || e instanceof SyntaxError
    ? 'Check the external Playwright storage state.' : e.message.split('\n')[0]);
  process.exitCode = 1;
}
