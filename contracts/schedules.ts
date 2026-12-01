export type ScheduleStatus = "방송" | "휴방" | "게릴라" | "미정";
export const NON_BROADCAST_SCHEDULE_STATUSES = ["휴방", "게릴라", "미정"] as const;

export interface ScheduleDto {
  content_access?: "normal" | "admin_archive";
  id: number;
  member_uid: number;
  date: string;
  start_time: string | null;
  title: string | null;
  status: ScheduleStatus;
  created_at: string | number | null;
}

export interface SchedulePayload {
  member_uid: number;
  date: string;
  start_time?: string | null;
  title?: string | null;
  status: ScheduleStatus;
}

export interface UpsertSchedulePayload extends SchedulePayload {
  id?: number;
}

/** Values shown when the editor confirmed the impending deletion. */
export type ScheduleConflictSnapshot = readonly [
  id: number,
  status: ScheduleStatus,
  startTime: string | null,
  title: string | null,
];

export interface SaveSchedulePayload extends UpsertSchedulePayload {
  confirmedConflicts?: readonly ScheduleConflictSnapshot[];
}

export const SCHEDULE_SAVE_CONFLICT = {
  changed: "SCHEDULE_IMPACT_CHANGED",
  inaccessible: "SCHEDULE_IMPACT_INACCESSIBLE",
  requestReused: "SCHEDULE_SAVE_KEY_REUSED",
} as const;

export interface SaveScheduleResult {
  success: boolean;
  action: "create" | "update" | "delete_conflicts";
  scheduleId: number | null;
  deletedIds: number[];
}
