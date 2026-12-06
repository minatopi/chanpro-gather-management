import { NextResponse } from "next/server";
import { COOKIE, getSession } from "@/lib/auth";
import { axiomIngest } from "@/lib/axiom";
import { reqInfo } from "@/lib/api";

export async function POST(req) {
  const session = await getSession();
  if (session) await axiomIngest([{ type: "admin_logout", ...reqInfo(req), user_id: session.sub, management_role: session.role }]);
  const form = req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded");
  const res = form ? NextResponse.redirect(new URL("/login", req.url), 303) : NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
