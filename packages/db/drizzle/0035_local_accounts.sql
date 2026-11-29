CREATE TABLE "local_accounts" (
	"username" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "local_accounts_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "local_accounts" ADD CONSTRAINT "local_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;