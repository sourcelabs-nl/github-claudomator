ALTER TABLE `tickets` ADD `claimed_by` text;
--> statement-breakpoint
UPDATE `tickets` SET `state` = 'ready' WHERE `state` = 'queued';