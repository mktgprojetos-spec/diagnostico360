CREATE TABLE `lead_contacts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`contactedAt` timestamp NOT NULL,
	`channel` varchar(20) NOT NULL DEFAULT 'anotacao',
	`note` text,
	`nextFollowUpAt` timestamp NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lead_contacts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `lead_contacts_user_idx` ON `lead_contacts` (`userId`,`contactedAt`);--> statement-breakpoint
INSERT INTO `lead_contacts` (`userId`, `contactedAt`, `channel`, `note`) SELECT `id`, COALESCE(`lastContactAt`, `updatedAt`), 'anotacao', `adminNote` FROM `users` WHERE `adminNote` IS NOT NULL AND `adminNote` <> '';--> statement-breakpoint
INSERT INTO `lead_contacts` (`userId`, `contactedAt`, `channel`, `note`) SELECT `id`, `lastContactAt`, 'outro', NULL FROM `users` WHERE `lastContactAt` IS NOT NULL AND (`adminNote` IS NULL OR `adminNote` = '');
