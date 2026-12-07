import { NextResponse } from "next/server";
import { guard, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { axiomIngest } from "@/lib/axiom";
import { accountPermissions } from "@/lib/management-access";
import { PERMISSION_KEYS, PERMISSION_PREFIX } from "@/lib/management-permissions";

const validId = (id) => typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export const GET = guard(async (req) => {
  const id = new URL(req.url).searchParams.get("id");
  if (!validId(id)) return fail("ユーザーIDが不正です");
  return NextResponse.json({ permissions: await accountPermissions(id.toLowerCase()) });
});

export const PUT = guard(async (req, { session, allows }) => {
  const { id, permissions } = await req.json();
  if (!validId(id) || !Array.isArray(permissions) || permissions.some((key) => !PERMISSION_KEYS.includes(key))) {
    return fail("ユーザーIDまたは権限が不正です");
  }
  const target = id.toLowerCase();
  const client = db();
  const { data, error } = await client.from("users").select("id").eq("id", target).maybeSingle();
  if (error) throw error;
  if (!data) return fail("ユーザーが見つかりません", 404);
  const keys = PERMISSION_KEYS.filter((key) => permissions.includes(key));
  const key = PERMISSION_PREFIX + target;
  const settings = client.from("app_settings");
  const previous = await settings.select("value,updated_at").eq("key", key).maybeSingle();
  if (previous.error) throw previous.error;
  const oldKeys = Array.isArray(previous.data?.value) ? previous.data.value : [];
  if (session.role !== "admin" && PERMISSION_KEYS.some((item) =>
    !allows(item) && oldKeys.includes(item) !== keys.includes(item))) {
    return fail("保持している権限だけを変更できます", 403);
  }
  const row = { key, value: keys, updated_at: new Date(Math.max(Date.now(), (Date.parse(previous.data?.updated_at) || 0) + 1)).toISOString() };
  const saved = previous.data
    ? await settings.update(row).eq("key", key).eq("updated_at", previous.data.updated_at).select("key").maybeSingle()
    : await settings.insert(row).select("key").single();
  if (saved.error?.code === "23505" || (!saved.error && !saved.data)) {
    return fail("権限が更新されました。ページを再読み込みしてください", 409);
  }
  if (saved.error) throw saved.error;
  await axiomIngest([{ type: "admin_management_permissions", user_id: session.sub, target_user_id: target, permissions: keys }]);
  return NextResponse.json({ permissions: keys });
});
