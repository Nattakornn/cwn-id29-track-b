import { parseArgs, promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, stat, copyFile, constants } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { externalState, maskedScreenshot } from './capture.mjs';

const env = process.env;
const string = { type: 'string' };
const { values } = parseArgs({ options: {
  state: string, nonce: string, tag: string, out: string, billing: string,
  empty: string, help: { type: 'boolean' }
} });
if (values.help) {
  console.log(`node backcheck.mjs --state PATH --nonce NONCE [--tag STUDENT_TAG]
  [--billing https://cloud.vast.ai/billing/] [--empty CSS_SELECTOR] [--out vast_backcheck.mp4]
Environment: VAST_STORAGE_STATE, NONCE, STUDENT_TAG, VAST_BILLING_URL, VAST_EMPTY_SELECTOR, BACKCHECK_OUT`);
  process.exit(0);
}
const nonce = values.nonce ?? env.NONCE;
const tag = values.tag ?? env.STUDENT_TAG ?? 'hw-29b-axq9g1';
const billing = new URL(values.billing ?? env.VAST_BILLING_URL ?? 'https://cloud.vast.ai/billing/');
const out = resolve(values.out ?? env.BACKCHECK_OUT ?? 'vast_backcheck.mp4');
const empty = values.empty ?? env.VAST_EMPTY_SELECTOR;
const viewport = { width: 1280, height: 720 };

async function main() {
  if (!nonce || !tag || billing.origin !== 'https://cloud.vast.ai' || billing.username || billing.password)
    throw Error('Invalid settings');
  const storageState = await externalState(values.state ?? env.VAST_STORAGE_STATE);
  const { chromium } = await import('playwright');
  const dir = await mkdtemp(join(tmpdir(), 'backcheck-'));
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport, storageState });
    page.setDefaultTimeout(15000);
    console.log('Waiting for the tagged Billing entry');
    await page.goto(billing.href, { waitUntil: 'domcontentloaded' });
    const entry = page.getByText(tag, { exact: false }).first();
    await entry.waitFor();
    await entry.evaluate(el => el.scrollIntoView({ block: 'center' }));
    // Record only a local display of masked frames. Raw account pages never enter the video.
    const display = await browser.newPage({ viewport, recordVideo: { dir, size: viewport } });
    await display.setContent(`<style>body{margin:0;background:#101827;color:white}
      div{font:18px/36px monospace;text-align:right;padding-right:16px}
      img{display:block;height:684px;margin:auto}</style><div></div><img>`);
    await display.evaluate(n => {
      function tick() {
        document.querySelector('div').textContent = n + '  ·  ' +
          new Date().toISOString().slice(0,19).replace('T',' ') + ' UTC';
      }
      tick(); setInterval(tick, 200);
    }, nonce);
    const start = performance.now();
    async function show(isBilling) {
      const until = performance.now() + 8000;
      do {
        const url = new URL(page.url());
        if (url.origin !== billing.origin || (isBilling ? url.pathname.replace(/\/$/, '') !==
          billing.pathname.replace(/\/$/, '') : !/^\/instances\/?$/.test(url.pathname))) throw Error('Redirect');
        if (isBilling && !await entry.isVisible()) throw Error('Billing entry lost');
        if (!isBilling && (!await notice.first().isVisible() ||
            await page.getByText(tag, { exact: false }).first().isVisible())) throw Error('Instances changed');
        const png = await maskedScreenshot(page, isBilling ? tag : '');
        await display.evaluate(async data => {
          const img = new Image();
          img.src = 'data:image/png;base64,' + data;
          await img.decode();
          document.querySelector('img').replaceWith(img);
        }, png.toString('base64'));
        await sleep(300);
      } while (performance.now() < until);
    }
    await show(true);
    console.log('Waiting for empty Instances');
    await page.goto('https://cloud.vast.ai/instances/', { waitUntil: 'domcontentloaded' });
    const notice = empty ? page.locator(empty) :
      page.getByText(/no (?:active |running |rented )?instances|you (?:do not|don't) have any instances|\b0 instances\b/i);
    await notice.first().waitFor();
    if (await page.getByText(tag, { exact: false }).first().isVisible()) throw Error('Still active');
    await show(false);
    if (performance.now() - start > 58000) throw Error('Timeout');
    const video = display.video();
    await display.context().close();
    const run = promisify(execFile);
    const mp4 = join(dir, 'checked.mp4');
    await run('ffmpeg', ['-v','error','-i',await video.path(),'-an','-c:v','libx264','-crf','28',
      '-pix_fmt','yuv420p','-movflags','+faststart',mp4]);
    const { stdout } = await run('ffprobe', ['-v','error','-show_entries','format=duration',
      '-of','default=nw=1:nk=1',mp4]);
    if (!(+stdout > 0 && +stdout <= 60) || (await stat(mp4)).size > 10000000) throw Error('Video limits');
    await copyFile(mp4, out, constants.COPYFILE_EXCL);
    console.log(out, +stdout, 'seconds');
  } finally {
    await browser?.close();
    await rm(dir, { recursive: true, force: true });
  }
}
main().catch(() => {
  console.error('Backcheck failed. Check external state, page selectors, video limits, ffmpeg and unused output path.');
  process.exitCode = 1;
});
