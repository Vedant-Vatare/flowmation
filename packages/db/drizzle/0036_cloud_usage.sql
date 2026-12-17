CREATE TABLE "cloud_monthly" (
	"key" text PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cloud_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner" uuid NOT NULL,
	"root" uuid NOT NULL,
	"state" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"started" timestamp with time zone,
	"since" timestamp with time zone,
	"expires" timestamp with time zone,
	"elapsed" integer DEFAULT 0 NOT NULL,
	"waited" integer DEFAULT 0 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"bytes" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cloud_runs" ADD CONSTRAINT "cloud_runs_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cloud_owner_created" ON "cloud_runs" USING btree ("owner","created");--> statement-breakpoint
CREATE INDEX "cloud_state" ON "cloud_runs" USING btree ("state","expires");--> statement-breakpoint
CREATE INDEX "cloud_root" ON "cloud_runs" USING btree ("root");