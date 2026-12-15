CREATE TABLE `api_usage` (
	`provider` text NOT NULL,
	`period` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`provider`, `period`)
);
--> statement-breakpoint
CREATE TABLE `articles` (
	`slug` text PRIMARY KEY NOT NULL,
	`tag` text NOT NULL,
	`category` text,
	`title` text NOT NULL,
	`lead` text NOT NULL,
	`excerpt` text NOT NULL,
	`minutes` integer DEFAULT 1 NOT NULL,
	`image` text DEFAULT '' NOT NULL,
	`date` text NOT NULL,
	`published_at` integer NOT NULL,
	`author` text NOT NULL,
	`source` text NOT NULL,
	`external_url` text,
	`body` text NOT NULL,
	`views` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `articles_category_idx` ON `articles` (`category`);--> statement-breakpoint
CREATE INDEX `articles_published_idx` ON `articles` (`published_at`);--> statement-breakpoint
CREATE TABLE `assets` (
	`symbol` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`cls` text NOT NULL,
	`market` text NOT NULL,
	`sector` text NOT NULL,
	`currency` text NOT NULL,
	`yahoo_symbol` text NOT NULL,
	`underlying` text,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `calendar_events` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`country` text NOT NULL,
	`indicator` text NOT NULL,
	`frequency` text NOT NULL,
	`impact` text NOT NULL,
	`note` text NOT NULL,
	`actual` text,
	`forecast` text,
	`previous` text,
	`source` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `calendar_date_idx` ON `calendar_events` (`date`);--> statement-breakpoint
CREATE INDEX `calendar_country_idx` ON `calendar_events` (`country`);--> statement-breakpoint
CREATE TABLE `fundamentals` (
	`symbol` text PRIMARY KEY NOT NULL,
	`dy` real,
	`pl` real,
	`pvp` real,
	`margin` real,
	`roe` real,
	`market_cap` real,
	`volume` real,
	`vacancy` real,
	`low52` real,
	`high52` real,
	`indicators` text NOT NULL,
	`source` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `history` (
	`symbol` text NOT NULL,
	`range` text NOT NULL,
	`series` text NOT NULL,
	`source` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`symbol`, `range`)
);
--> statement-breakpoint
CREATE TABLE `job_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job` text NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`status` text NOT NULL,
	`details` text
);
--> statement-breakpoint
CREATE INDEX `job_runs_job_idx` ON `job_runs` (`job`,`started_at`);--> statement-breakpoint
CREATE TABLE `quotes` (
	`symbol` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`price` real NOT NULL,
	`change` real NOT NULL,
	`currency` text,
	`spark` text,
	`source` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snapshots` (
	`key` text PRIMARY KEY NOT NULL,
	`json` text NOT NULL,
	`fresh_until` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
