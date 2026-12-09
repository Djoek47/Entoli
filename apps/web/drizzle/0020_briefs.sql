CREATE TABLE "briefs" (
	"id" text PRIMARY KEY NOT NULL,
	"app_id" text NOT NULL,
	"say" text NOT NULL,
	"steps" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "apps" ADD COLUMN "brief_url" text;--> statement-breakpoint
ALTER TABLE "apps" ADD COLUMN "brief_hour" integer;--> statement-breakpoint
ALTER TABLE "briefs" ADD CONSTRAINT "briefs_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "briefs_app" ON "briefs" USING btree ("app_id","created_at");