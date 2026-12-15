import { eq } from "drizzle-orm";
import type { AuthenticatedUser } from "./auth";
import { getDatabase } from "../db/client";
import { users } from "../db/schema";

export type AttendanceAccess = {
  userId: string;
  roleCode: "administrator" | "manager" | "employee";
  departmentId?: string;
};

export async function getAttendanceAccess(user: AuthenticatedUser): Promise<AttendanceAccess | null> {
  if (user.role.code === "administrator" || user.role.code === "employee") {
    return { userId: user.id, roleCode: user.role.code };
  }

  if (user.role.code === "manager") {
    const [profile] = await getDatabase().select({ departmentId: users.departmentId })
      .from(users).where(eq(users.id, user.id)).limit(1);
    return profile
      ? { userId: user.id, roleCode: "manager", departmentId: profile.departmentId }
      : null;
  }

  return null;
}

export function canAccessAttendanceEmployee(
  access: AttendanceAccess,
  employee: { id: string; departmentId: string },
) {
  if (access.roleCode === "administrator") return true;
  if (access.roleCode === "manager") return employee.departmentId === access.departmentId;
  return employee.id === access.userId;
}
