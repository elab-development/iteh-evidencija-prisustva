import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
});

export const departments = pgTable("departments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  roleId: uuid("role_id").notNull().references(() => roles.id),
  departmentId: uuid("department_id").notNull().references(() => departments.id),
});

export const activities = pgTable("activities", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  description: text("description"),
});

export const scheduleEntries = pgTable("schedule_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id),
  activityId: uuid("activity_id").notNull().references(() => activities.id),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
}, (table) => [
  check("schedule_entries_valid_period", sql`${table.endsAt} > ${table.startsAt}`),
  index("schedule_entries_user_start_idx").on(table.userId, table.startsAt),
  unique("schedule_entries_user_term_unique").on(
    table.userId, table.activityId, table.startsAt, table.endsAt,
  ),
]);

export const attendanceStatus = pgEnum("attendance_status", [
  "present",
  "absent",
  "excused",
]);

export const attendance = pgTable("attendance", {
  id: uuid("id").primaryKey().defaultRandom(),
  scheduleEntryId: uuid("schedule_entry_id").notNull()
    .references(() => scheduleEntries.id),
  status: attendanceStatus("status").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("attendance_schedule_entry_unique").on(table.scheduleEntryId),
]);
