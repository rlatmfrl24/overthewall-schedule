import { SCHEDULE_SAVE_CONFLICT, type SaveScheduleResult, type ScheduleConflictSnapshot } from "../../../../contracts/schedules";
import type {
  ScheduleActor,
  ScheduleWriteInput,
} from "../domain/schedule";
import type { ScheduleWriteRepository } from "./ports/schedule-write-repository";

type ConflictCode = typeof SCHEDULE_SAVE_CONFLICT[keyof typeof SCHEDULE_SAVE_CONFLICT];

export class ScheduleSaveConflict extends Error {
  readonly code: ConflictCode;

  constructor(code: ConflictCode, message: string) {
    super(message);
    this.code = code;
  }
}

export const saveSchedule = (
  repository: ScheduleWriteRepository,
  input: ScheduleWriteInput,
  actor: ScheduleActor,
  confirmedConflicts?: readonly ScheduleConflictSnapshot[],
): Promise<SaveScheduleResult> =>
  repository.saveWithConflictResolution(input, actor, confirmedConflicts);
