import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import AdminClient from "./client";
export const dynamic = "force-dynamic";
export default async function Page() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "viewer") redirect("/viewer");
  return <AdminClient />;
}
