import type { ScheduleInputMode, ScheduleInputModeResponse } from "@contracts/schedule-input-mode";
import type { ScheduleInputModeRepository } from "../application/ports/schedule-input-mode-repository";

export class D1ScheduleInputModeRepository implements ScheduleInputModeRepository {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async read(userId: string): Promise<ScheduleInputMode | null> {
    const row = await this.db.prepare("SELECT mode FROM schedule_input_modes WHERE user_id = ?")
      .bind(userId).first<ScheduleInputModeResponse>();
    return row?.mode ?? null;
  }

  async save(userId: string, mode: ScheduleInputMode): Promise<ScheduleInputMode> {
    const row = await this.db.prepare(`
      INSERT INTO schedule_input_modes (user_id, mode) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET mode = excluded.mode
      RETURNING mode
    `).bind(userId, mode).first<ScheduleInputModeResponse>();
    if (!row) throw new Error("Could not persist schedule input mode");
    return row.mode;
  }
}
