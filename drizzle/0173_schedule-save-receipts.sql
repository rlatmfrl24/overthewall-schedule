CREATE TABLE `schedule_save_receipts` (
	`actor_key` text NOT NULL,
	`request_key` text NOT NULL,
	`request_hash` text NOT NULL,
	`result_json` text NOT NULL,
	PRIMARY KEY(`actor_key`, `request_key`)
);
