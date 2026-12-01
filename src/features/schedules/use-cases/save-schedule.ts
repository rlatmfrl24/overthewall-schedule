import { format } from "date-fns";
import type { ScheduleConflictSnapshot } from "@contracts/schedules";
import { saveSchedule } from "../api/schedules";
import type { ScheduleStatus } from "../model/schedule";

export type SaveScheduleInput = {
  id?: number;
  member_uid: number;
  date: Date;
  start_time: string | null;
  title: string;
  status: ScheduleStatus;
  confirmedConflicts?: readonly ScheduleConflictSnapshot[];
};

export async function saveScheduleWithConflicts(input: SaveScheduleInput, requestId?: string, token?: string | null) {
  const dateStr = format(input.date, "yyyy-MM-dd");
  return saveSchedule({
    id: input.id,
    member_uid: input.member_uid,
    date: dateStr,
    start_time: input.start_time,
    title: input.title,
    status: input.status,
    ...(input.confirmedConflicts ? { confirmedConflicts: input.confirmedConflicts } : {}),
  }, requestId, token);
}


