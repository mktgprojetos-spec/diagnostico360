ALTER TABLE `strategic_plans` ADD `stage` enum('sessao','contratacao','liberado') DEFAULT 'sessao' NOT NULL;--> statement-breakpoint
ALTER TABLE `strategic_plans` ADD `period` enum('trimestral','semestral','anual');--> statement-breakpoint
ALTER TABLE `strategic_plans` ADD `priceInCents` int;--> statement-breakpoint
ALTER TABLE `strategic_plans` ADD `paymentStatus` enum('pending','paid') DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `strategic_plans` ADD `paymentId` varchar(80);--> statement-breakpoint
ALTER TABLE `strategic_plans` ADD `paidAt` timestamp;--> statement-breakpoint
ALTER TABLE `strategic_plans` ADD `sessionValidatedAt` timestamp;