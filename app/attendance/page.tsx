import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "../../lib/auth";
import { AttendanceRecords } from "./records";

export const metadata = { title: "Evidencija prisustva | Evidencija prisustva" };

export default async function AttendancePage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  if (!["employee", "manager", "administrator"].includes(user.role.code)) redirect("/");

  return <AttendanceRecords roleCode={user.role.code} />;
}
