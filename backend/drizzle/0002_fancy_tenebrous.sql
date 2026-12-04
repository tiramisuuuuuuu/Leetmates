ALTER TABLE "users" ADD COLUMN "activitySharing" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "leetcodeId";