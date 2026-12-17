CREATE TABLE `journey_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`assessmentId` int,
	`planId` int,
	`event` varchar(60) NOT NULL,
	`source` varchar(60),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `journey_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `journey_events_event_idx` ON `journey_events` (`event`,`createdAt`);--> statement-breakpoint
CREATE INDEX `journey_events_user_idx` ON `journey_events` (`userId`);
