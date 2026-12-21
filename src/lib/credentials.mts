import type { DatabaseSync } from "node:sqlite";
import { hashPassword, verifyPassword } from "./password.mts";

export function blockedDemoAccount(email: string) {
  return process.env.NODE_ENV === "production" && email.toLowerCase().endsWith("@example.test");
}

export async function authorizeCredentials(
  db: DatabaseSync,
  credentials: Partial<Record<"email" | "password", unknown>>,
) {
  const { email, password } = credentials;
  if (typeof email !== "string" || typeof password !== "string") return null;

  const normalized = email.trim().toLowerCase();
  if (
    normalized.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ||
    normalized.includes("\0") ||
    !password.length ||
    !password.isWellFormed() ||
    Buffer.byteLength(password) > 1024
  ) return null;

  const user = db.prepare(
    "SELECT id, name, email, password_hash FROM users WHERE email = ?",
  ).get(normalized);
  if (!user || typeof user.password_hash !== "string") {
    // Keep the scrypt work comparable for unknown and incorrect credentials.
    await hashPassword(password);
    return null;
  }
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid || blockedDemoAccount(normalized)) return null;

  return { id: String(user.id), name: String(user.name), email: String(user.email) };
}
