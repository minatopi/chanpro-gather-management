import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { sessionPermissions } from "@/lib/management-access";
import AdminClient from "./client";
export const dynamic = "force-dynamic";
export default async function Page() {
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
  return <AdminClient permissions={permissions || []} loadError={permissionError} />;
}
