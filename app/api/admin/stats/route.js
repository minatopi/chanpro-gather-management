import { NextResponse } from "next/server";
import { guard } from "@/lib/api";
import { db } from "@/lib/db";
import { axiomQuery } from "@/lib/axiom";
import { loadStatus } from "@/lib/status";
import { readSettings } from "@/lib/settings";

const safeCount = async (q) => {
  try { const { count, error } = await q; if (error) throw error; return count || 0; } catch { return null; }
};

export const GET = guard(async () => {
  const sb = db(); const now = new Date().toISOString();
  const head = { count: "exact", head: true };
  const [users, verified, banned, openReports, openUserReports, ipBans] = await Promise.all([
    safeCount(sb.from("users").select("id", head)),
    safeCount(sb.from("users").select("id", head).eq("verified", true)),
    safeCount(sb.from("users").select("id", head).gt("ban_until", now)),
    safeCount(sb.from("gather_reports").select("id", head).eq("status", "open")),
    safeCount(sb.from("reports").select("id", head).neq("status", "resolved")),
    safeCount(sb.from("banned_ip_addresses").select("ip_hash", head).neq("kind", "admin_lock").or(`expires_at.is.null,expires_at.gt.${now}`)),
  ]);
  const settings = await readSettings(sb);

  let activity = null, activityError = "";
  try {
    const ds = (process.env.AXIOM_DATASET || "chanpro").replace(/[^\w-]/g, "");
    activity = await axiomQuery(`['${ds}'] | where _time > ago(24h) | summarize n=count() by type | order by n desc | take 12`);
  } catch (e) { activityError = e.message; }

  let adminLogins = null;
  try {
    const ds2 = (process.env.AXIOM_DATASET || "chanpro").replace(/[^\w-]/g, "");
    adminLogins = await axiomQuery(`['${ds2}'] | where _time > ago(30d) | where type in ("admin_login_success","admin_login_failed") | sort by _time desc | take 5`);
  } catch { /* 表示のみ */ }

  const history = await loadStatus(30, settings);
  const featureStatus = history.historyError ? null : history.current;

  return NextResponse.json({ users, verified, banned, openReports, openUserReports, ipBans, settings, configured: history.configured, activity, activityError, featureStatus, adminLogins });
});
