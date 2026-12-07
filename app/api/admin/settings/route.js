import { NextResponse } from "next/server";
import { guard, fail } from "@/lib/api";
import { applySetting, readSettings } from "@/lib/settings";

export const GET = guard(async () => NextResponse.json({ settings: await readSettings() }));

export const PUT = guard(async (req, { allows }) => {
  const { key, value } = await req.json();
  if (!allows("setting:" + key)) return fail("forbidden", 403);
  try { await applySetting(key, value); } catch (e) { if (e.status === 400) return fail(e.message); throw e; }
  return NextResponse.json({ ok: true });
});
