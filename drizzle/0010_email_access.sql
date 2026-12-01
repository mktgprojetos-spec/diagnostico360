ALTER TABLE `users` ADD `marketingConsent` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `marketingConsentAt` timestamp;
