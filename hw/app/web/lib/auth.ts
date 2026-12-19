import type { Principal } from "./access";

export type Account = Principal & { username: string };
export type SessionUser = Account & { id: number };
export type StoredUser = SessionUser & { password_hash: string };

const MOCK_PASSWORD = "Hw-test-pass";

// The seed must hash these fixture passwords before inserting users.
// Mock mode uses the fixture password. Other modes (gpu) seed the same four accounts
// only when SEED_PASSWORD is set in the environment, so no real password lives in the repository.
export function mockAccounts(): (Account & { password: string })[] {
  const password = process.env.AI_MODE === "mock" ? MOCK_PASSWORD : process.env.SEED_PASSWORD;
  if (!password) return [];
  return [
    { username: "staff1", role: "staff", unit_id: "U1", password },
    { username: "staff2", role: "staff", unit_id: "U2", password },
    { username: "reviewer1", role: "reviewer", unit_id: null, password },
    { username: "admin1", role: "admin", unit_id: null, password },
  ];
}

// Share one instance across routes in the web process. Store only the random
// session ID in an HttpOnly cookie. A restart invalidates all sessions.
export function createAuth(
  findUser: (username: string) => Promise<StoredUser | null>,
  comparePassword: (password: string, hash: string) => Promise<boolean>,
) {
  const sessions = new Map<string, { user: SessionUser; expires: number }>();
  const lifetime = 8 * 60 * 60 * 1000;

  async function login(username: string, password: string) {
    if (!username || !password) return null;
    // A database volume can survive a switch from mock to GPU mode.
    if (process.env.AI_MODE !== "mock" && password === MOCK_PASSWORD) return null;
    const account = await findUser(username);
    if (!account || !(await comparePassword(password, account.password_hash))) return null;
    const { id, role, unit_id } = account;
    const user = { id, username: account.username, role, unit_id };
    const now = Date.now();
    for (const [key, entry] of sessions) {
      if (entry.expires <= now) sessions.delete(key);
    }
    const token = crypto.randomUUID();
    const expires = now + lifetime;
    sessions.set(token, { user, expires });
    return { token, expires, user: { ...user } };
  }

  function session(token: string | undefined): SessionUser | null {
    if (!token) return null;
    const entry = sessions.get(token);
    if (!entry) return null;
    if (entry.expires <= Date.now()) {
      sessions.delete(token);
      return null;
    }
    return { ...entry.user };
  }

  function logout(token: string) {
    sessions.delete(token);
  }

  return { login, session, logout };
}
