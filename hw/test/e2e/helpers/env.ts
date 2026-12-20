/** Shared constants for the e2e suite (TEST-PLAN.md §2). No real secrets here: mock-mode values only. */

export const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:3431';
/** Value of TEST_KEY in app/.env.example (mock mode test key, not a secret). */
export const TEST_KEY = process.env.TEST_KEY ?? 'hw-test-key';
/** Shared password of the 4 mock-mode accounts (README-final.md "บัญชีทดสอบ"). */
export const PASSWORD = process.env.TEST_PASSWORD ?? 'Hw-test-pass';

export type Account = 'staff1' | 'staff2' | 'reviewer1' | 'admin1';

/** Landing page after login for each account (app/web/app/login/page.tsx). */
export const HOME: Record<Account, string> = {
  staff1: '/submit',
  staff2: '/submit',
  reviewer1: '/results',
  admin1: '/telemetry',
};

export const UNIT: Partial<Record<Account, string>> = { staff1: 'U1', staff2: 'U2' };

export const FINAL_STATUSES = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'] as const;
export const PENDING_STATUSES = ['QUEUED', 'PROCESSING'] as const;
export const FINAL_RE = /^(OK|WARN|ALERT|INVALID|ERROR)$/;
