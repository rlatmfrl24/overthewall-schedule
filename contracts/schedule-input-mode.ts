export type ScheduleInputMode = "single" | "stepper";

export interface ScheduleInputModeResponse {
  mode: ScheduleInputMode;
}

export const DEFAULT_SCHEDULE_INPUT_MODE: ScheduleInputMode = "single";

export function isScheduleInputMode(value: unknown): value is ScheduleInputMode {
  return value === "single" || value === "stepper";
}
