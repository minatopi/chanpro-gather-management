import crypto from "node:crypto";
import { cookies } from "next/headers";

export const COOKIE = "admin_session";
export const SESSION_TTL = 8 * 60 * 60;
const sha = (value) => crypto.createHash("sha256").update(value).digest();
const equal = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
// Password inputs strip line breaks. Remove trailing line endings from secrets pasted into deployment settings.
const fixedSecret = (value) => value?.replace(/[\r\n]+$/, "");

function config() {
  const viewer = fixedSecret(process.env.ADMIN_VIEW_PASSWORD);
  const full = fixedSecret(process.env.ADMIN_FULL_PASSWORD);
  const admin = full || fixedSecret(process.env.ADMIN_PASSWORD);
  const configuredSecret = process.env.ADMIN_SESSION_SECRET;
  if (!admin && !viewer) return { error: "管理サイト用の固定パスワードがサーバーに設定されていません。" };
  if (viewer && viewer === admin) {
    return { error: "ADMIN_FULL_PASSWORD（または ADMIN_PASSWORD）と ADMIN_VIEW_PASSWORD に異なる値を設定してください。" };
  }
  if (configuredSecret && (configuredSecret === viewer || configuredSecret === admin)) {
    return { error: "ADMIN_SESSION_SECRET に固定パスワードとは異なる値を設定してください。" };
  }
  const legacyKey = !full && admin;
  const signingKey = legacyKey || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = configuredSecret || (signingKey
    ? crypto.createHmac("sha256", signingKey).update("chanpro-management-session-key").digest("hex")
    : null);
  return secret ? { viewer, admin, secret } : { error: "ADMIN_SESSION_SECRET または SUPABASE_SERVICE_ROLE_KEY を設定してください。" };
}

export function loginConfigurationError() {
  return config().error;
}

export function accessForPassword(password) {
  const keys = config();
  if (keys.error || typeof password !== "string" || password.length > 1024) return null;
  if (keys.admin && equal(password, keys.admin)) return "admin";
  return keys.viewer && equal(password, keys.viewer) ? "viewer" : null;
}

export async function authenticateAccount(db, username, password) {
  if (typeof username !== "string" || typeof password !== "string") return null;
  username = username.trim();
  if (!username || username.length > 100 || !password || password.length > 1024) return null;
  const { data, error } = await db().from("users")
    .select("id,password_hash,ban_until").eq("username", username).maybeSingle();
  if (error) throw error;
  if (!data || !equal(sha(password).toString("hex"), data.password_hash || "")) return null;
  return { id: data.id, banned: Date.parse(data.ban_until) > Date.now() };
}

function signature(payload, role, keys) {
  return crypto.createHmac("sha256", keys.secret)
    .update(JSON.stringify(["chanpro-management-v2", keys[role], payload])).digest("base64url");
}

export function signSession(role, sub) {
  const keys = config();
  if (!["viewer", "admin"].includes(role) || !keys?.[role] || !sub) throw new Error("Invalid management session");
  const payload = Buffer.from(JSON.stringify({
    role, sub, exp: Math.floor(Date.now() / 1000) + SESSION_TTL, n: crypto.randomUUID(),
  })).toString("base64url");
  return `${payload}.${signature(payload, role, keys)}`;
}

export function verifySession(token) {
  const keys = config();
  if (!token || token.length > 2048 || keys.error) return null;
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!["viewer", "admin"].includes(session.role) || !keys[session.role] || typeof session.sub !== "string" || !session.sub ||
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
