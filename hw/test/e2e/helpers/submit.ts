import { expect, type APIResponse, type Page } from '@playwright/test';

export type SubmitOk = { ok: true; batchId: string; count: number };
export type SubmitRejected = { ok: false; error: string };

/**
 * S-SUBMIT(lines, urgent) through /submit. The textarea value is `lines.join('\n')`
 * exactly as given (no trimming), so tests can send leading/trailing spaces.
 * Waits for submit-ok or submit-error and returns what the page showed.
 */
export async function submitViaUI(
  page: Page,
  lines: string[],
  urgent = false,
): Promise<SubmitOk | SubmitRejected> {
  if (!/\/submit(\?|$)/.test(new URL(page.url()).pathname)) await page.goto('/submit');
  const text = page.getByTestId('submit-text');
  await text.fill(lines.join('\n'));
  const box = page.getByTestId('submit-urgent');
  if (urgent) await box.check();
  else await box.uncheck();
  await page.getByTestId('submit-send').click();
  const ok = page.getByTestId('submit-ok');
  const err = page.getByTestId('submit-error');
  await expect(ok.or(err)).toBeVisible({ timeout: 15_000 });
  if (await ok.isVisible()) {
    return {
      ok: true,
      batchId: (await ok.getAttribute('data-batch-id')) ?? '',
      count: Number(await ok.getAttribute('data-count')),
    };
  }
  return { ok: false, error: (await err.innerText()).trim() };
}

/** S-SUBMIT that must be accepted: asserts submit-ok[data-count = lines.length] and returns the batch id. */
export async function submitAccepted(page: Page, lines: string[], urgent = false): Promise<string> {
  const res = await submitViaUI(page, lines, urgent);
  expect(res.ok, `submit should be accepted, page said: ${'error' in res ? res.error : ''}`).toBe(true);
  const ok = page.getByTestId('submit-ok');
  await expect(ok).toHaveAttribute('data-count', String(lines.length));
  return (res as SubmitOk).batchId;
}

/**
 * S-SUBMIT-API(lines, urgent): same body the page sends, with the cookies of the
 * page's context. Use it to fill the queue quickly (G6 · G10 · RES-2).
 */
export async function submitViaAPI(page: Page, lines: string[], urgent = false): Promise<APIResponse> {
  return page.request.post('/api/submit', { data: { lines: lines.join('\n'), urgent } });
}
