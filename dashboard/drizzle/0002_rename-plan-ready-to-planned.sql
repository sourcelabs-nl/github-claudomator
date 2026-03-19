UPDATE tickets SET state = 'planned' WHERE state = 'plan_ready';
--> statement-breakpoint
UPDATE notifications SET event_type = 'planned' WHERE event_type = 'plan_ready';
