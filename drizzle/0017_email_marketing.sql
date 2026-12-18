CREATE TABLE `mkt_contacts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320) NOT NULL,
	`name` varchar(180),
	`company` varchar(180),
	`phone` varchar(40),
	`tags` varchar(500) NOT NULL DEFAULT '',
	`origin` varchar(20) NOT NULL DEFAULT 'clientes',
	`status` varchar(20) NOT NULL DEFAULT 'ativo',
	`unsubscribedAt` timestamp NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `mkt_contacts_id` PRIMARY KEY(`id`),
	CONSTRAINT `mkt_contacts_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `mkt_campaigns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(180) NOT NULL,
	`subject` varchar(200) NOT NULL,
	`body` text NOT NULL,
	`audience` text,
	`status` varchar(20) NOT NULL DEFAULT 'rascunho',
	`startedAt` timestamp NULL,
	`finishedAt` timestamp NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `mkt_campaigns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mkt_sends` (
	`id` int AUTO_INCREMENT NOT NULL,
	`campaignId` int NOT NULL,
	`contactId` int NOT NULL,
	`token` varchar(40) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'fila',
	`error` varchar(500),
	`sentAt` timestamp NULL,
	`openedAt` timestamp NULL,
	`openCount` int NOT NULL DEFAULT 0,
	`clickedAt` timestamp NULL,
	`clickCount` int NOT NULL DEFAULT 0,
	`repliedAt` timestamp NULL,
	`unsubscribedAt` timestamp NULL,
	`followUpNote` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `mkt_sends_id` PRIMARY KEY(`id`),
	CONSTRAINT `mkt_sends_token_unique` UNIQUE(`token`),
	CONSTRAINT `mkt_sends_campaign_contact_unique` UNIQUE(`campaignId`,`contactId`)
);
--> statement-breakpoint
CREATE INDEX `mkt_sends_status_idx` ON `mkt_sends` (`status`,`sentAt`);
