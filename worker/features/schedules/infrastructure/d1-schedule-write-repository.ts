import type { ApplyScheduleImageGroup } from "../../../../contracts/schedule-image-import";
import { imageContext, imageResult, applyImageGroup } from "./d1-schedule-image-apply";
import {
  NON_BROADCAST_SCHEDULE_STATUSES,
  SCHEDULE_SAVE_CONFLICT,
  type SaveScheduleResult,
  type ScheduleConflictSnapshot,
} from "../../../../contracts/schedules";
import type {
  ScheduleActor,
  ScheduleWriteInput,
} from "../domain/schedule";
import type { ScheduleWriteRepository } from "../application/ports/schedule-write-repository";
import { ScheduleSaveConflict } from "../application/save-schedule";
import type { SiteId } from "@contracts/site-definition";
import { publicationHiddenSql } from "../../content-access";
import { scheduleWriteRestriction } from "./public-schedule-write-policy";

type ScheduleIdRow = { id: number };

const UPDATE_LOG_COLUMNS = `
  schedule_id,
  member_uid,
  member_name,
  actor_id,
  actor_name,
  actor_ip,
  schedule_date,
  action,
  title,
  previous_status
`;

const actorBindings = (actor: ScheduleActor) => [
  actor.actorId,
  actor.actorName,
  actor.actorIp,
];

const createLogStatement = (
  db: D1Database,
  input: ScheduleWriteInput,
  actor: ScheduleActor,
) =>
  db
    .prepare(
      `INSERT INTO update_logs (${UPDATE_LOG_COLUMNS})
       VALUES (
         last_insert_rowid(),
         ?,
         (SELECT name FROM members WHERE uid = ? LIMIT 1),
         ?, ?, ?, ?, 'create', ?, NULL
       )`,
    )
    .bind(
      input.memberUid,
      input.memberUid,
      ...actorBindings(actor),
      input.date,
      input.title,
    );

const conflictPredicate = (input: ScheduleWriteInput, retainedIds: number[] = []) => {
  const common = `member_uid = ? AND date = ?${retainedIds.length ? " AND id NOT IN (SELECT value FROM json_each(?))" : ""}`;
  const commonBindings: unknown[] = [input.memberUid, input.date, ...(retainedIds.length ? [JSON.stringify(retainedIds)] : [])];

  if (input.status === "미정") {
    return { sql: common, bindings: commonBindings };
  }

  const withoutCurrent = `${common} AND id <> ?`;
  const bindings = [...commonBindings, input.id ?? -1];

  if (input.status === "방송") {
    return {
      sql: `${withoutCurrent} AND status IN (${NON_BROADCAST_SCHEDULE_STATUSES.map(status => `'${status}'`).join(", ")})`,
      bindings,
    };
  }

  return { sql: withoutCurrent, bindings };
};

export class D1ScheduleWriteRepository implements ScheduleWriteRepository {
  private readonly db: D1Database;
  private readonly siteId: SiteId;

  constructor(db: D1Database, siteId: SiteId = "otw") {
    this.db = db;
    this.siteId = siteId;
  }

  private async batch(statements: D1PreparedStatement[], input: ScheduleWriteInput | { id: number }, actor: ScheduleActor) {
    const guards = this.siteId === "luvdia" && !actor.isAdmin ? [scheduleWriteRestriction(this.db, input, true)] : [];
    return (await this.db.batch([...guards, ...statements, ...guards])).slice(guards.length, guards.length + statements.length);
  }

  private prepareSave(input: ScheduleWriteInput, actor: ScheduleActor, retainedIds: number[] = []): D1PreparedStatement[] {
    const predicate = conflictPredicate(input, retainedIds);
    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(`SELECT id FROM schedules WHERE ${predicate.sql} ORDER BY id`)
        .bind(...predicate.bindings),
      this.db
        .prepare(
          `INSERT INTO update_logs (${UPDATE_LOG_COLUMNS})
           SELECT
             id,
             member_uid,
             (
               SELECT name
               FROM members
               WHERE members.uid = schedules.member_uid
               LIMIT 1
             ),
             ?, ?, ?, date, 'delete', title, status
           FROM schedules
           WHERE ${predicate.sql}`,
        )
        .bind(...actorBindings(actor), ...predicate.bindings),
      this.db
        .prepare(`DELETE FROM schedules WHERE ${predicate.sql}`)
        .bind(...predicate.bindings),
    ];

    if (input.status === "미정") {
      return statements;
    }

    if (input.id !== null) {
      statements.push(
        this.db
          .prepare(
            `INSERT INTO update_logs (${UPDATE_LOG_COLUMNS})
             SELECT
               id,
               ?,
               (SELECT name FROM members WHERE uid = ? LIMIT 1),
               ?, ?, ?, ?, 'update', ?, status
             FROM schedules
             WHERE id = ?`,
          )
          .bind(
            input.memberUid,
            input.memberUid,
            ...actorBindings(actor),
            input.date,
            input.title,
            input.id,
          ),
        this.db
          .prepare(
            `UPDATE schedules
             SET member_uid = ?, date = ?, start_time = ?, title = ?, status = ?
             WHERE id = ?`,
          )
          .bind(
            input.memberUid,
            input.date,
            input.startTime,
            input.title,
            input.status,
            input.id,
          ),
      );

      return statements;
    }

    statements.push(
      this.db
        .prepare(
          `INSERT INTO schedules (member_uid, date, start_time, title, status)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          input.memberUid,
          input.date,
          input.startTime,
          input.title,
          input.status,
        ),
      createLogStatement(this.db, input, actor),
    );

    return statements;
  }

  private guardConfirmedConflicts(input: ScheduleWriteInput, confirmed: readonly ScheduleConflictSnapshot[]) {
    const predicate = conflictPredicate(input);
    const visible = `content_access = 'normal' AND NOT (${publicationHiddenSql("schedules", "schedules", this.siteId)})`;
    return this.db.prepare(`
      WITH actual AS (
        SELECT id, status, start_time, title, (${visible}) AS visible FROM schedules WHERE ${predicate.sql}
      ), confirmed AS (
        SELECT json_extract(value, '$[0]') AS id, json_extract(value, '$[1]') AS status,
          json_extract(value, '$[2]') AS start_time, json_extract(value, '$[3]') AS title
        FROM json_each(?)
      )
      SELECT CASE
        WHEN EXISTS(SELECT 1 FROM actual WHERE NOT visible)
          OR EXISTS(SELECT 1 FROM schedules WHERE id = ? AND NOT (${visible}))
          THEN json_extract('[]', 'schedule_save_inaccessible')
        WHEN (SELECT count(*) FROM actual) <> (SELECT count(*) FROM confirmed)
          OR EXISTS(
            SELECT 1 FROM actual a LEFT JOIN confirmed c ON c.id = a.id
            WHERE c.id IS NULL OR a.status IS NOT c.status OR a.start_time IS NOT c.start_time OR a.title IS NOT c.title
          )
          OR (? IS NOT NULL AND NOT EXISTS(SELECT 1 FROM schedules WHERE id = ?))
          THEN json_extract('[]', 'schedule_save_impact_changed')
        ELSE 1 END
    `).bind(...predicate.bindings, JSON.stringify(confirmed), input.id, input.id, input.id);
  }

  async saveWithConflictResolution(
    input: ScheduleWriteInput,
    actor: ScheduleActor,
    confirmed: readonly ScheduleConflictSnapshot[] = [],
  ): Promise<SaveScheduleResult> {
    const action = input.status === "미정" ? "delete_conflicts" : input.id !== null ? "update" : "create";
    const statements = [this.guardConfirmedConflicts(input, confirmed), ...this.prepareSave(input, actor)];

    const key = actor.requestId;
    const actorKey = actor.actorId ? `user:${actor.actorId}` : "guest";
    const requestHash = key
      ? Array.from(new Uint8Array(await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify([input, confirmed])),
      )), byte => byte.toString(16).padStart(2, "0")).join("")
      : null;
    const readReceipt = async () => {
      if (!key) return null;
      const receipt = await this.db.prepare(`
        SELECT request_hash, result_json FROM schedule_save_receipts WHERE actor_key = ? AND request_key = ?
      `).bind(actorKey, key).first<{ request_hash: string; result_json: string }>();
      if (!receipt) return null;
      if (receipt.request_hash !== requestHash) {
        throw new ScheduleSaveConflict(SCHEDULE_SAVE_CONFLICT.requestReused, "이미 사용한 저장 요청입니다. 입력 내용을 확인한 뒤 다시 저장해주세요.");
      }
      return JSON.parse(receipt.result_json) as SaveScheduleResult;
    };
    if (key) {
      const previous = await readReceipt();
      if (previous) return previous;
      // The create audit row is the last insert and records the newly allocated schedule ID.
      const resultId = action === "create" ? "(SELECT schedule_id FROM update_logs WHERE id = last_insert_rowid())" : "?";
      statements.push(this.db.prepare(`
        INSERT INTO schedule_save_receipts (actor_key, request_key, request_hash, result_json)
        VALUES (?, ?, ?, json_object('success', json('true'), 'action', ?, 'scheduleId', ${resultId}, 'deletedIds', json(?)))
      `).bind(
        actorKey, key, requestHash, action,
        ...(action === "create" ? [] : [action === "update" ? input.id : null]),
        JSON.stringify(confirmed.map(([id]) => id)),
      ));
    }
    let results: D1Result[];
    try {
      const [, ...written] = await this.batch(statements, input, actor);
      results = written;
    } catch (error) {
      // A concurrent delivery may have committed before this batch checked the conflict set or inserted its receipt.
      const previous = await readReceipt();
      if (previous) return previous;
      if (error instanceof Error && error.message.includes("schedule_save_inaccessible")) {
        throw new ScheduleSaveConflict(SCHEDULE_SAVE_CONFLICT.inaccessible, "확인할 수 없는 일정이 있어 저장하지 못했습니다.");
      }
      if (error instanceof Error && error.message.includes("schedule_save_impact_changed")) {
        throw new ScheduleSaveConflict(SCHEDULE_SAVE_CONFLICT.changed, "기존 일정이 바뀌었습니다. 삭제 대상을 다시 확인해주세요.");
      }
      throw error;
    }
    const scheduleId = input.status === "미정" ? null : input.id ?? Number(results[3].meta.last_row_id);
    return { success:true, action,
      scheduleId: scheduleId !== null && Number.isSafeInteger(scheduleId) ? scheduleId : null,
      deletedIds: results[0].results.map(row => (row as ScheduleIdRow).id) };
  }

  imageContext(memberUid: number, date: string, actor: ScheduleActor) {
    return imageContext(this.db, this.siteId, memberUid, date, actor);
  }
  imageResult(operationId: string, actor: ScheduleActor) {
    return imageResult(this.db, this.siteId, operationId, actor);
  }
  applyImageGroup(group: ApplyScheduleImageGroup, actor: ScheduleActor) {
    return applyImageGroup(this.db, this.siteId, group, actor,
      (input, retainedIds) => this.prepareSave(input, actor, retainedIds), conflictPredicate,
      (statements, input) => this.batch(statements, input, actor));
  }

  async create(input: ScheduleWriteInput, actor: ScheduleActor): Promise<void> {
    await this.batch([
      this.db
        .prepare(
          `INSERT INTO schedules (member_uid, date, start_time, title, status)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          input.memberUid,
          input.date,
          input.startTime,
          input.title,
          input.status,
        ),
      createLogStatement(this.db, input, actor),
    ], input, actor);
  }

  async update(input: ScheduleWriteInput, actor: ScheduleActor): Promise<void> {
    if (input.id === null) {
      throw new Error("Schedule ID is required for update");
    }

    await this.batch([
      this.db
        .prepare(
          `INSERT INTO update_logs (${UPDATE_LOG_COLUMNS})
           SELECT
             id,
             ?,
             (SELECT name FROM members WHERE uid = ? LIMIT 1),
             ?, ?, ?, ?, 'update', ?, status
           FROM schedules
           WHERE id = ?`,
        )
        .bind(
          input.memberUid,
          input.memberUid,
          ...actorBindings(actor),
          input.date,
          input.title,
          input.id,
        ),
      this.db
        .prepare(
          `UPDATE schedules
           SET member_uid = ?, date = ?, start_time = ?, title = ?, status = ?
           WHERE id = ?`,
        )
        .bind(
          input.memberUid,
          input.date,
          input.startTime,
          input.title,
          input.status,
          input.id,
        ),
    ], input, actor);
  }

  async delete(id: number, actor: ScheduleActor): Promise<void> {
    await this.batch([
      this.db
        .prepare(
          `INSERT INTO update_logs (${UPDATE_LOG_COLUMNS})
           SELECT
             id,
             member_uid,
             (
               SELECT name
               FROM members
               WHERE members.uid = schedules.member_uid
               LIMIT 1
             ),
             ?, ?, ?, date, 'delete', title, status
           FROM schedules
           WHERE id = ?`,
        )
        .bind(...actorBindings(actor), id),
      this.db.prepare("DELETE FROM schedules WHERE id = ?").bind(id),
    ], { id }, actor);
  }
}
