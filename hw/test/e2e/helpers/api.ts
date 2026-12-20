import { expect, type APIRequestContext } from '@playwright/test';
import { TEST_KEY } from './env';

/**
 * Test API helpers (/api/test/*). Use them only to prepare state (reset, pause);
 * the behaviour under test goes through the UI.
 */

const testHeaders = { 'X-Test-Key': TEST_KEY };

/** GET /api/health until it answers 200 {"status":"ok"} (Entry criteria · TEST-PLAN.md §7.1). */
export async function waitHealthy(request: APIRequestContext, timeoutMs = 60_000): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          const res = await request.get('/api/health', { timeout: 5_000 });
          if (res.status() !== 200) return `HTTP ${res.status()}`;
          return (await res.json()).status;
        } catch (e) {
          return String(e);
        }
      },
      { timeout: timeoutMs, intervals: [500, 1_000, 2_000], message: '/api/health = {"status":"ok"}' },
    )
    .toBe('ok');
}

/** S-RESET · clears items/results/report, resumes the Dispatcher, seq starts again at 1. */
export async function resetSystem(request: APIRequestContext): Promise<void> {
  const res = await request.post('/api/test/reset', { headers: testHeaders });
  expect(res.status(), `POST /api/test/reset → ${res.status()} ${await res.text()}`).toBe(200);
}

/** S-PAUSE(p) · stop (true) or resume (false) the Dispatcher. */
export async function setDispatcherPaused(request: APIRequestContext, paused: boolean): Promise<void> {
  const res = await request.post('/api/test/dispatcher', { headers: testHeaders, data: { paused } });
  expect(res.status(), `POST /api/test/dispatcher {paused:${paused}} → ${res.status()}`).toBe(200);
}
