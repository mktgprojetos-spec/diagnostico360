ALTER TABLE `users` ADD `adminNote` text;--> statement-breakpoint
ALTER TABLE `users` ADD `lastContactAt` timestamp;--> statement-breakpoint
ALTER TABLE `assessments` ADD `resultViewedAt` timestamp;--> statement-breakpoint
ALTER TABLE `assessments` ADD `reportEmailSentAt` timestamp;--> statement-breakpoint
ALTER TABLE `assessments` ADD `reportViewedAt` timestamp;
