ALTER TABLE `assessments` ADD `shareToken` varchar(40);--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_shareToken_unique` ON `assessments` (`shareToken`);
