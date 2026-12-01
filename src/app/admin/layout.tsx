import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/authorization/actor";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin" };

/** UX gate only (404 for non-staff). Every admin API re-checks the role server-side. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const staff = await db.staffRole.findUnique({ where: { userId: user.userId } });
  if (!staff) notFound();
  return <div data-role={staff.role}>{children}</div>;
}
