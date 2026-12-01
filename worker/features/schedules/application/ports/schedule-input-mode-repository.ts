import type { ScheduleInputMode } from "@contracts/schedule-input-mode";

export interface ScheduleInputModeRepository {
  read: (userId: string) => Promise<ScheduleInputMode | null>;
  save: (userId: string, mode: ScheduleInputMode) => Promise<ScheduleInputMode>;
}
