CREATE TYPE "public"."criticality" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."dependency_type" AS ENUM('depends_on', 'blocks', 'relates_to');--> statement-breakpoint
CREATE TYPE "public"."increment_status" AS ENUM('planned', 'in_progress', 'blocked', 'done', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."priority" AS ENUM('low', 'medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('discovery', 'active', 'maintenance', 'sunset');--> statement-breakpoint
CREATE TYPE "public"."risk_level" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TABLE "dependencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_increment_id" uuid NOT NULL,
	"target_increment_id" uuid NOT NULL,
	"type" "dependency_type" DEFAULT 'depends_on' NOT NULL,
	"criticality" "criticality" DEFAULT 'medium' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "increments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" "increment_status" DEFAULT 'planned' NOT NULL,
	"value" numeric DEFAULT 0 NOT NULL,
	"cost" numeric DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"owner" text DEFAULT '' NOT NULL,
	"confidence" integer DEFAULT 70 NOT NULL,
	"risk_level" "risk_level" DEFAULT 'medium' NOT NULL,
	"priority" "priority" DEFAULT 'medium' NOT NULL,
	"effort" integer DEFAULT 0 NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"target_segment" text DEFAULT '' NOT NULL,
	"business_goal" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kpis" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"increment_id" uuid NOT NULL,
	"label" text NOT NULL,
	"target" text DEFAULT '' NOT NULL,
	"current" text DEFAULT '' NOT NULL,
	"unit" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"color" text DEFAULT '#6366f1' NOT NULL,
	"owner" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" "product_status" DEFAULT 'active' NOT NULL,
	"strategic_horizon" text DEFAULT '' NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dependencies" ADD CONSTRAINT "dependencies_source_increment_id_increments_id_fk" FOREIGN KEY ("source_increment_id") REFERENCES "public"."increments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dependencies" ADD CONSTRAINT "dependencies_target_increment_id_increments_id_fk" FOREIGN KEY ("target_increment_id") REFERENCES "public"."increments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "increments" ADD CONSTRAINT "increments_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kpis" ADD CONSTRAINT "kpis_increment_id_increments_id_fk" FOREIGN KEY ("increment_id") REFERENCES "public"."increments"("id") ON DELETE cascade ON UPDATE no action;