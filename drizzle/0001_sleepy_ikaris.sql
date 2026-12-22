CREATE TABLE `login_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`window_started_at` integer NOT NULL
);
--> statement-breakpoint
DROP INDEX "assignments_course_idx";--> statement-breakpoint
DROP INDEX "courses_join_code_unique";--> statement-breakpoint
DROP INDEX "courses_instructor_idx";--> statement-breakpoint
DROP INDEX "enrollments_student_idx";--> statement-breakpoint
DROP INDEX "enrollments_course_student_unique";--> statement-breakpoint
DROP INDEX "saved_analyses_user_idx";--> statement-breakpoint
DROP INDEX "sessions_user_idx";--> statement-breakpoint
DROP INDEX "submissions_student_idx";--> statement-breakpoint
DROP INDEX "submissions_attempt_unique";--> statement-breakpoint
DROP INDEX "users_email_unique";--> statement-breakpoint
ALTER TABLE `courses` ALTER COLUMN "dataset_id" TO "dataset_id" text NOT NULL;--> statement-breakpoint
CREATE INDEX `assignments_course_idx` ON `assignments` (`course_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `courses_join_code_unique` ON `courses` (`join_code`);--> statement-breakpoint
CREATE INDEX `courses_instructor_idx` ON `courses` (`instructor_id`);--> statement-breakpoint
CREATE INDEX `enrollments_student_idx` ON `enrollments` (`student_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `enrollments_course_student_unique` ON `enrollments` (`course_id`,`student_id`);--> statement-breakpoint
CREATE INDEX `saved_analyses_user_idx` ON `saved_analyses` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `submissions_student_idx` ON `submissions` (`student_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `submissions_attempt_unique` ON `submissions` (`assignment_id`,`student_id`,`attempt`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
ALTER TABLE `assignments` ADD `dataset_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `must_change_password` integer DEFAULT false NOT NULL;