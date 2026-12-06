import { NextResponse } from "next/server";
import { accessForPassword, authenticateAccount, loginConfigured, signSession, COOKIE, SESSION_TTL } from "@/lib/auth";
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
  if (!loginConfigured()) {
    return NextResponse.json({ error: "管理サイトの固定パスワードまたはセッション署名鍵のサーバー設定を確認してください" }, { status: 503 });
  }
  const m = reqInfo(req);
  const f = fails.get(m.ip) || { n: 0, until: 0 };
  if (f.until > Date.now() || (await blocked(m.ip))) {
    await axiomIngest([{ type: "admin_login_locked", ...m, reason: "ロック中/BAN中のIPからの試行" }]);
    return NextResponse.json({ error: "しばらく待ってから再試行してください" }, { status: 429 });
  }
  const { username, password, fixedPassword } = (await req.json().catch(() => null)) || {};
  const role = accessForPassword(fixedPassword);
  let userId;
  try {
    userId = role && await authenticateAccount(db, username, password);
  } catch {
    return NextResponse.json({ error: "認証サービスに接続できません" }, { status: 503 });
  }
  if (!userId) {
    f.n += 1;
    const locked = f.n >= MAX_FAILS;
    if (locked) { f.until = Date.now() + LOCK_MIN * 60000; await lockIp(m.ip); f.n = 0; }
    fails.set(m.ip, f);
    await new Promise((r) => setTimeout(r, 600));
    await axiomIngest([{ type: "admin_login_failed", ...m, attempt: locked ? MAX_FAILS : f.n }, ...(locked ? [{ type: "admin_login_locked", ...m, reason: `${MAX_FAILS}回失敗のため${LOCK_MIN}分ロック` }] : [])]);
    return NextResponse.json({ error: "ユーザー名、パスワード、固定パスワードを確認してください" }, { status: 401 });
  }
  fails.delete(m.ip);
  await axiomIngest([{ type: "admin_login_success", ...m, user_id: userId, management_role: role }]);
  const res = NextResponse.json({ ok: true, destination: role === "admin" ? "/admin" : "/viewer" });
  res.cookies.set(COOKIE, signSession(role, userId), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: SESSION_TTL });
  return res;
}
