CREATE TABLE "dismissedMatches" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "dismissedMatches_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"userId" uuid NOT NULL,
	"dismissedUserId" uuid NOT NULL,
	"dismissed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dismissedMatches_user_dismissed_unique" UNIQUE("userId","dismissedUserId")
);
--> statement-breakpoint
ALTER TABLE "dismissedMatches" ADD CONSTRAINT "dismissedMatches_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dismissedMatches" ADD CONSTRAINT "dismissedMatches_dismissedUserId_users_id_fk" FOREIGN KEY ("dismissedUserId") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;