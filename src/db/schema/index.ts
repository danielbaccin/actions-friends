import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  bigserial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  numeric,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const actions = pgTable("actions", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description"),
  prizeDescription: text("prize_description").notNull(),
  imageUrl: text("image_url"),
  startNumber: integer("start_number").notNull().default(0),
  endNumber: integer("end_number").notNull(),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
  pixKey: text("pix_key"),
  pixHolderName: varchar("pix_holder_name", { length: 160 }),
  drawDate: timestamp("draw_date", { withTimezone: true, mode: "date" }),
  notes: text("notes"),
  status: varchar("status", { length: 20 }).$type<"draft" | "active" | "closed" | "cancelled">().notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("actions_status_check", sql`${table.status} IN ('draft', 'active', 'closed', 'cancelled')`),
  check("actions_number_range_check", sql`${table.startNumber} >= 0 AND ${table.endNumber} >= ${table.startNumber}`),
  check("actions_unit_price_check", sql`${table.unitPrice} > 0`),
]);

export const participants = pgTable("participants", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 30 }),
  phoneNormalized: varchar("phone_normalized", { length: 20 }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("participants_phone_normalized_unique").on(table.phoneNormalized)
    .where(sql`${table.phoneNormalized} IS NOT NULL`),
]);

export const sales = pgTable("sales", {
  id: uuid("id").defaultRandom().primaryKey(),
  actionId: uuid("action_id").notNull().references(() => actions.id),
  participantId: uuid("participant_id").notNull().references(() => participants.id),
  quantity: integer("quantity").notNull(),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
  status: varchar("status", { length: 20 }).$type<"pending" | "confirmed" | "cancelled">().notNull().default("confirmed"),
  paymentReference: text("payment_reference"),
  notes: text("notes"),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: "date" }).defaultNow(),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "date" }),
  cancellationReason: text("cancellation_reason"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("sales_status_check", sql`${table.status} IN ('pending', 'confirmed', 'cancelled')`),
  check("sales_quantity_check", sql`${table.quantity} > 0`),
  check("sales_unit_price_check", sql`${table.unitPrice} > 0`),
  check("sales_total_amount_check", sql`${table.totalAmount} = ${table.quantity} * ${table.unitPrice}`),
  check("sales_status_timestamps_check", sql`(${table.status} <> 'confirmed' OR ${table.confirmedAt} IS NOT NULL) AND (${table.status} <> 'cancelled' OR ${table.cancelledAt} IS NOT NULL)`),
  index("idx_sales_action_status").on(table.actionId, table.status),
  index("idx_sales_participant").on(table.participantId),
  index("idx_sales_created_at").on(table.createdAt),
]);

export const actionNumbers = pgTable("action_numbers", {
  id: uuid("id").defaultRandom().primaryKey(),
  actionId: uuid("action_id").notNull().references(() => actions.id),
  number: integer("number").notNull(),
  status: varchar("status", { length: 20 }).$type<"available" | "sold" | "blocked">().notNull().default("available"),
  saleId: uuid("sale_id").references(() => sales.id),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  unique("action_numbers_action_number_unique").on(table.actionId, table.number),
  check("action_numbers_status_check", sql`${table.status} IN ('available', 'sold', 'blocked')`),
  check("action_numbers_sale_consistency_check", sql`(${table.status} = 'sold' AND ${table.saleId} IS NOT NULL) OR (${table.status} IN ('available', 'blocked') AND ${table.saleId} IS NULL)`),
  index("idx_action_numbers_available").on(table.actionId, table.number).where(sql`${table.status} = 'available'`),
]);

export const actionResults = pgTable("action_results", {
  id: uuid("id").defaultRandom().primaryKey(),
  actionId: uuid("action_id").notNull().unique().references(() => actions.id),
  winningNumber: integer("winning_number").notNull(),
  winnerParticipantId: uuid("winner_participant_id").notNull().references(() => participants.id),
  drawDate: timestamp("draw_date", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  drawReference: text("draw_reference"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  foreignKey({
    name: "action_results_action_number_fk",
    columns: [table.actionId, table.winningNumber],
    foreignColumns: [actionNumbers.actionId, actionNumbers.number],
  }),
]);

export const auditLogs = pgTable("audit_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  actionId: uuid("action_id").references(() => actions.id),
  saleId: uuid("sale_id").references(() => sales.id),
  eventType: varchar("event_type", { length: 80 }).notNull(),
  description: text("description"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const adminInvites = pgTable("admin_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 254 }).notNull(),
  emailNormalized: varchar("email_normalized", { length: 254 }).notNull(),
  role: varchar("role", { length: 20 }).$type<"owner" | "admin">().notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "date" }),
  createdByAdminId: uuid("created_by_admin_id").notNull().references(() => adminUsers.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("admin_invites_role_check", sql`${table.role} IN ('owner', 'admin')`),
  index("idx_admin_invites_email").on(table.emailNormalized),
  index("idx_admin_invites_expiry").on(table.expiresAt),
]);

export type Action = typeof actions.$inferSelect;
export type NewAction = typeof actions.$inferInsert;
export type Participant = typeof participants.$inferSelect;
export type NewParticipant = typeof participants.$inferInsert;
export type Sale = typeof sales.$inferSelect;
export type NewSale = typeof sales.$inferInsert;

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 254 }).notNull(),
  emailNormalized: varchar("email_normalized", { length: 254 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: varchar("role", { length: 20 }).$type<"owner" | "admin">().notNull().default("admin"),
  status: varchar("status", { length: 20 }).$type<"active" | "inactive">().notNull().default("active"),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("admin_users_role_check", sql`${table.role} IN ('owner', 'admin')`),
  check("admin_users_status_check", sql`${table.status} IN ('active', 'inactive')`),
]);

export const adminSessions = pgTable("admin_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminUserId: uuid("admin_user_id").notNull().references(() => adminUsers.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  index("idx_admin_sessions_user").on(table.adminUserId),
  index("idx_admin_sessions_expiry").on(table.expiresAt),
]);
