import { after, NextResponse } from "next/server";
import { accessForPassword, authenticateAccount, loginConfigurationError, signSession, COOKIE, SESSION_TTL } from "@/lib/auth";
import { axiomIngest } from "@/lib/axiom";
import { db, hashIp } from "@/lib/db";
import { reqInfo } from "@/lib/api";

const fails = new Map();           // インスタンス内の失敗回数
const MAX_FAILS = 5, LOCK_MIN = 15;

// Gather側のIP BAN と、管理ログイン用ロック("adminlock:<hash>")の両方を確認(Vercelの複数インスタンスでも有効)
async function blocked(ip) {
  try {
    const h = hashIp(ip);
    const { data } = await db().from("banned_ip_addresses").select("ip_hash,expires_at").in("ip_hash", [h, "adminlock:" + h]);
    return (data || []).some((r) => !r.expires_at || new Date(r.expires_at).getTime() > Date.now());
  } catch { return false; }
}
async function lockIp(ip) {
  try {
    await db().from("banned_ip_addresses").upsert({ ip_hash: "adminlock:" + hashIp(ip), kind: "admin_lock", reason: "管理サイトのログイン失敗が多いためロック", expires_at: new Date(Date.now() + LOCK_MIN * 60000).toISOString() }, { onConflict: "ip_hash" });
  } catch { /* DB未設定でもメモリ上のロックは有効 */ }
}

export async function POST(req) {
  const configurationError = loginConfigurationError();
  if (configurationError) return NextResponse.json({ error: configurationError }, { status: 503 });
  const m = reqInfo(req);
  const f = fails.get(m.ip) || { n: 0, until: 0 };
  if (f.until > Date.now() || (await blocked(m.ip))) {
    after(() => axiomIngest([{ type: "admin_login_locked", ...m, reason: "ロック中/BAN中のIPからの試行" }]));
    return NextResponse.json({ error: "このIPからのログインが制限されています。連続失敗によるロックの場合は15分後に再試行してください。" }, { status: 429 });
  }
  const { username, password, fixedPassword } = (await req.json().catch(() => null)) || {};
  const role = accessForPassword(fixedPassword);
  let account;
  try {
    account = await authenticateAccount(db, username, password);
  } catch {
    return NextResponse.json({ error: "Gather の認証情報を取得できません。管理サイトの Supabase 接続設定を確認してください。" }, { status: 503 });
  }
  if (!account || !role || account.banned) {
    const reason = !account ? "account_credentials" : !role ? "fixed_password" : "account_banned";
    f.n += 1;
    const locked = f.n >= MAX_FAILS;
    if (locked) { f.until = Date.now() + LOCK_MIN * 60000; await lockIp(m.ip); f.n = 0; }
    fails.set(m.ip, f);
    await new Promise((r) => setTimeout(r, 600));
    await axiomIngest([{ type: "admin_login_failed", ...m, reason, attempt: locked ? MAX_FAILS : f.n }, ...(locked ? [{ type: "admin_login_locked", ...m, reason: `${MAX_FAILS}回失敗のため${LOCK_MIN}分ロック` }] : [])]);
    const messages = {
      account_credentials: "Gather 本体で使っているユーザー名とパスワードを確認してください。",
      fixed_password: "管理サイト用の固定パスワードが一致しません。全権限用または閲覧専用の固定パスワードを入力してください。",
      account_banned: "この Gather アカウントは利用停止中です。",
    };
    return NextResponse.json({ error: messages[reason] }, { status: reason === "account_banned" ? 403 : 401 });
  }
  fails.delete(m.ip);
  after(() => axiomIngest([{ type: "admin_login_success", ...m, user_id: account.id, management_role: role }]));
  const res = NextResponse.json({ ok: true, destination: "/admin" });
  res.cookies.set(COOKIE, signSession(role, account.id), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: SESSION_TTL });
  return res;
}
