import { createHash, randomBytes } from "node:crypto";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export function createRefreshTokenStore() {
  // Demo only: use a persistent database in production.
  const activeTokens = new Map();

  function issue(userId, ttlDays) {
    const token = randomBytes(48).toString("base64url");
    const tokenHash = sha256(token);
    const expiresAt = Date.now() + ttlDays * 24 * 60 * 60 * 1000;

    activeTokens.set(tokenHash, { userId: String(userId), expiresAt });
    return { token, expiresAt };
  }

  function consume(token) {
    if (!token) return null;

    const tokenHash = sha256(token);
    const record = activeTokens.get(tokenHash);
    // Delete before returning so a refresh token can only be used once.
    activeTokens.delete(tokenHash);

    if (!record || record.expiresAt <= Date.now()) return null;
    return { userId: record.userId };
  }

  function revoke(token) {
    if (token) activeTokens.delete(sha256(token));
  }

  return { issue, consume, revoke };
}
