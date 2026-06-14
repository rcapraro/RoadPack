import { relations } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------
export const productStatusEnum = pgEnum("product_status", [
  "discovery",
  "active",
  "maintenance",
  "sunset",
]);

export const incrementStatusEnum = pgEnum("increment_status", [
  "planned",
  "in_progress",
  "blocked",
  "done",
  "cancelled",
]);

export const riskLevelEnum = pgEnum("risk_level", ["low", "medium", "high"]);

export const priorityEnum = pgEnum("priority", [
  "low",
  "medium",
  "high",
  "critical",
]);

export const dependencyTypeEnum = pgEnum("dependency_type", [
  "depends_on",
  "blocks",
  "relates_to",
]);

export const criticalityEnum = pgEnum("criticality", [
  "low",
  "medium",
  "high",
]);

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------
export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#6366f1"),
  owner: text("owner").notNull().default(""),
  description: text("description").notNull().default(""),
  status: productStatusEnum("status").notNull().default("active"),
  strategicHorizon: text("strategic_horizon").notNull().default(""),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const increments = pgTable("increments", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  status: incrementStatusEnum("status").notNull().default("planned"),
  value: numeric("value", { mode: "number" }).notNull().default(0),
  cost: numeric("cost", { mode: "number" }).notNull().default(0),
  currency: text("currency").notNull().default("EUR"),
  owner: text("owner").notNull().default(""),
  confidence: integer("confidence").notNull().default(70), // 0-100 (%)
  riskLevel: riskLevelEnum("risk_level").notNull().default("medium"),
  priority: priorityEnum("priority").notNull().default("medium"),
  effort: integer("effort").notNull().default(0), // story points / person-days
  progress: integer("progress").notNull().default(0), // 0-100 (%)
  tags: text("tags").array().notNull().default([]),
  targetSegment: text("target_segment").notNull().default(""),
  businessGoal: text("business_goal").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  // Postgres does not auto-index the referencing side of a FK; index it so
  // cascade deletes (product → increments) and product-scoped reads don't
  // sequential-scan.
  index("increments_product_id_idx").on(t.productId),
]);

export const kpis = pgTable("kpis", {
  id: uuid("id").primaryKey().defaultRandom(),
  incrementId: uuid("increment_id")
    .notNull()
    .references(() => increments.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  target: text("target").notNull().default(""),
  current: text("current").notNull().default(""),
  unit: text("unit").notNull().default(""),
}, (t) => [
  // Hit on every increment update (kpis are replaced wholesale) and cascade
  // delete.
  index("kpis_increment_id_idx").on(t.incrementId),
]);

export const dependencies = pgTable("dependencies", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceIncrementId: uuid("source_increment_id")
    .notNull()
    .references(() => increments.id, { onDelete: "cascade" }),
  targetIncrementId: uuid("target_increment_id")
    .notNull()
    .references(() => increments.id, { onDelete: "cascade" }),
  type: dependencyTypeEnum("type").notNull().default("depends_on"),
  criticality: criticalityEnum("criticality").notNull().default("medium"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("dependencies_source_increment_id_idx").on(t.sourceIncrementId),
  index("dependencies_target_increment_id_idx").on(t.targetIncrementId),
]);

// ---------------------------------------------------------------------------
// Relations
// ---------------------------------------------------------------------------
export const productsRelations = relations(products, ({ many }) => ({
  increments: many(increments),
}));

export const incrementsRelations = relations(increments, ({ one, many }) => ({
  product: one(products, {
    fields: [increments.productId],
    references: [products.id],
  }),
  kpis: many(kpis),
  outgoingDependencies: many(dependencies, { relationName: "source" }),
  incomingDependencies: many(dependencies, { relationName: "target" }),
}));

export const kpisRelations = relations(kpis, ({ one }) => ({
  increment: one(increments, {
    fields: [kpis.incrementId],
    references: [increments.id],
  }),
}));

export const dependenciesRelations = relations(dependencies, ({ one }) => ({
  source: one(increments, {
    fields: [dependencies.sourceIncrementId],
    references: [increments.id],
    relationName: "source",
  }),
  target: one(increments, {
    fields: [dependencies.targetIncrementId],
    references: [increments.id],
    relationName: "target",
  }),
}));

// ---------------------------------------------------------------------------
// Inferred types
// ---------------------------------------------------------------------------
export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type Increment = typeof increments.$inferSelect;
export type NewIncrement = typeof increments.$inferInsert;
export type Kpi = typeof kpis.$inferSelect;
export type NewKpi = typeof kpis.$inferInsert;
export type Dependency = typeof dependencies.$inferSelect;
export type NewDependency = typeof dependencies.$inferInsert;
