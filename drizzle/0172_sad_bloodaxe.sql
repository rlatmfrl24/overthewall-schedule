CREATE TABLE `schedule_input_modes` (
	`user_id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	CONSTRAINT "schedule_input_modes_mode_check" CHECK("schedule_input_modes"."mode" IN ('single', 'stepper'))
);
