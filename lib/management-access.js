import { db } from "./db";
import { PERMISSION_KEYS, PERMISSION_PREFIX } from "./management-permissions";

export async function accountPermissions(id) {
  const { data, error } = await db().from("app_settings").select("value")
    .eq("key", PERMISSION_PREFIX + id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return Array.isArray(data.value) ? PERMISSION_KEYS.filter((key) => data.value.includes(key)) : [];
}

export async function sessionPermissions(session) {
  if (session.role === "admin") return PERMISSION_KEYS;
  const { data, error } = await db().from("users").select("ban_until").eq("id", session.sub).maybeSingle();
  if (error) throw error;
  if (!data || Date.parse(data.ban_until) > Date.now()) return [];
  return accountPermissions(session.sub);
}
