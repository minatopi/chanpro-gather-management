import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { sessionPermissions } from "@/lib/management-access";
import LegacyOverview from "../viewer/overview";
import AdminClient from "./client";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permissions = await sessionPermissions(session);
  const { username } = await searchParams;
  return <AdminClient permissions={permissions || []} legacy={permissions === null ? <LegacyOverview username={username} /> : null} />;
}
