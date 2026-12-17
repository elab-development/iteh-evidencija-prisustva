import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "../../lib/auth";
import { adminRole } from "../../lib/admin-api";
import { AdminPanel } from "./panel";

export const metadata = { title: "Administratorski panel | Evidencija prisustva" };

export default async function AdminPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  if (user.role.code !== adminRole) redirect("/");

  return <AdminPanel />;
}
