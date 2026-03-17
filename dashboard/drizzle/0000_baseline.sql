CREATE TABLE IF NOT EXISTS `notifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ticket_id` integer,
	`event_type` text NOT NULL,
	`message` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `ticket_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ticket_id` integer NOT NULL,
	`stream` text DEFAULT 'stdout' NOT NULL,
	`content` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `tickets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`issue_number` integer NOT NULL,
	`repo` text NOT NULL,
	`title` text NOT NULL,
	`state` text DEFAULT 'assessing' NOT NULL,
	`plan_summary` text,
	`questions` text,
	`pr_url` text,
	`feedback` text,
	`clarification_comment_id` integer,
	`description` text,
	`assessment_comment_id` integer,
	`pid` integer,
	`assessment_summary` text,
	`implementation_summary` text,
	`complexity` text,
	`openspec_available` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `tickets_issue_number_repo_unique` ON `tickets` (`issue_number`,`repo`);