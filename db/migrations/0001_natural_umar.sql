CREATE TABLE `price_stats` (
	`symbol` text PRIMARY KEY NOT NULL,
	`low52` real,
	`high52` real,
	`volume` real,
	`updated_at` integer NOT NULL
);
