import crypto from "node:crypto";
import { cookies } from "next/headers";

export const COOKIE = "admin_session";
export const SESSION_TTL = 8 * 60 * 60;
const sha = (value) => crypto.createHash("sha256").update(value).digest();
const equal = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

function config() {
  const { ADMIN_VIEW_PASSWORD: viewer, ADMIN_FULL_PASSWORD: admin, ADMIN_SESSION_SECRET: secret } = process.env;
  if (!viewer || !admin || !secret || viewer === admin || secret === viewer || secret === admin) return null;
  return { viewer, admin, secret };
}

export function accessForPassword(password) {
  const keys = config();
  if (!keys || typeof password !== "string" || password.length > 1024) return null;
  if (equal(password, keys.admin)) return "admin";
  return equal(password, keys.viewer) ? "viewer" : null;
}

export async function authenticateAccount(db, username, password) {
  if (typeof username !== "string" || typeof password !== "string") return null;
  username = username.trim();
  if (!username || username.length > 100 || !password || password.length > 1024) return null;
  const { data, error } = await db().from("users")
    .select("id,password_hash,ban_until").eq("username", username).maybeSingle();
  if (error) throw error;
  if (!data || !equal(sha(password).toString("hex"), data.password_hash || "")) return null;
  if (data.ban_until && Date.parse(data.ban_until) > Date.now()) return null;
  return data.id;
}

function signature(payload, role, keys) {
  return crypto.createHmac("sha256", keys.secret)
    .update(JSON.stringify(["chanpro-management-v2", keys[role], payload])).digest("base64url");
}

export function signSession(role, sub) {
  const keys = config();
  if (!keys || !["viewer", "admin"].includes(role) || !sub) throw new Error("Invalid management session");
  const payload = Buffer.from(JSON.stringify({
    role, sub, exp: Math.floor(Date.now() / 1000) + SESSION_TTL, n: crypto.randomUUID(),
  })).toString("base64url");
  return `${payload}.${signature(payload, role, keys)}`;
}

export function verifySession(token) {
  const keys = config();
  if (!token || token.length > 2048 || !keys) return null;
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!["viewer", "admin"].includes(session.role) || typeof session.sub !== "string" || !session.sub ||
      !Number.isSafeInteger(session.exp) || session.exp <= Date.now() / 1000 ||
      !equal(sig, signature(payload, session.role, keys))) return null;
    return session;
  } catch {
    return null;
  }
}

export async function getSession() {
  return verifySession((await cookies()).get(COOKIE)?.value);
}
