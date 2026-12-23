ALTER TABLE `assignments` ADD `show_readings` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `assignments` SET `show_readings` = 1 WHERE `template_id` = 'lab-03-samples-and-weights';