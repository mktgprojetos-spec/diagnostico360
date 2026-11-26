CREATE TABLE `plan_ai_runs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`planId` int NOT NULL,
	`task` varchar(40) NOT NULL,
	`model` varchar(120),
	`promptTokens` int NOT NULL DEFAULT 0,
	`completionTokens` int NOT NULL DEFAULT 0,
	`ok` boolean NOT NULL DEFAULT true,
	`error` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `plan_ai_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plan_sources` (
	`id` int AUTO_INCREMENT NOT NULL,
	`planId` int NOT NULL,
	`kind` enum('transcript','note','document') NOT NULL,
	`title` varchar(200) NOT NULL,
	`content` longtext NOT NULL,
	`processedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `plan_sources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `strategic_plans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`assessmentId` int NOT NULL,
	`companyId` int NOT NULL,
	`userId` int NOT NULL,
	`status` enum('draft','published') NOT NULL DEFAULT 'draft',
	`data` longtext NOT NULL,
	`revision` int NOT NULL DEFAULT 0,
	`publishedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `strategic_plans_id` PRIMARY KEY(`id`),
	CONSTRAINT `strategic_plans_assessmentId_unique` UNIQUE(`assessmentId`)
);
--> statement-breakpoint
CREATE INDEX `plan_ai_runs_plan_idx` ON `plan_ai_runs` (`planId`);--> statement-breakpoint
CREATE INDEX `plan_sources_plan_idx` ON `plan_sources` (`planId`);