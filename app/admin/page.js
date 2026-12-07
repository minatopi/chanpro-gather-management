import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { sessionPermissions } from "@/lib/management-access";
import LegacyOverview from "../viewer/overview";
import AdminClient from "./client";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }) {
  const session = await getSession();
  if (!session) redirect("/login");
  let permissions;
  let permissionError = "";
  try {
    permissions = await sessionPermissions(session);
  } catch (error) {
    console.error("Could not load management permissions", error);
    permissionError = "管理サイトの権限を取得できませんでした。ページを再読み込みしてください。";
  }
  const { username } = await searchParams;
  return <AdminClient permissions={permissions || []} legacy={permissionError ? <p role="alert" className="notice err">{permissionError}</p> : permissions === null ? <LegacyOverview username={username} /> : null} />;
}
