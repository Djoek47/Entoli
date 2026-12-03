CREATE TABLE "approvals" (
	"id" text PRIMARY KEY NOT NULL,
	"app_id" text NOT NULL,
	"by" text,
	"approvers" jsonb NOT NULL,
	"said" text NOT NULL,
	"summary" text NOT NULL,
	"steps" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "approvals_app" ON "approvals" USING btree ("app_id","status");