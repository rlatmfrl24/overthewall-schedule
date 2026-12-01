import { expect, it } from "vitest";
import { buildImageGroups, confirmImageWeek, inspectImageRows, mapImageMember, type EditableImageRow } from "./schedule-image-draft";
import type { ScheduleImageContext } from "@contracts/schedule-image-import";
const row = (change: Partial<EditableImageRow> = {}): EditableImageRow => ({ clientId:"1",sourceMemberName:"하루",memberUid:1,date:"2026-11-12",sourceDate:"목요일",weekday:4,
  startTime:"21:00",sourceTime:"21:00",dateShiftDays:0,needsWeekConfirmation:false,timeState:"specified",status:"방송",title:null,needsReview:[],selected:true,...change });
const context: ScheduleImageContext = { expected:"[]",schedules:[] };
const contexts = new Map([["1:2026-11-12",context]]);
it("requires_confirmation_before_using_displayed_week", () => {
  const rows=[row({ date:null,needsWeekConfirmation:true,dateShiftDays:1 })];
  expect(inspectImageRows(rows,contexts).unresolved.has("1")).toBe(true);
  expect(confirmImageWeek(rows,"2026-11-09")[0]).toMatchObject({date:"2026-11-13",needsWeekConfirmation:false});
});
it("maps_same_unresolved_name_once_for_all_matching_rows", () => {
  expect(mapImageMember([row({memberUid:null}),row({clientId:"2",memberUid:null}),row({clientId:"3",sourceMemberName:"다른 이름",memberUid:null})],"1",2).map(r=>r.memberUid)).toEqual([2,2,null]);
});
it("excludes_exact_duplicates_against_saved_and_draft_rows", () => {
  const rows=[row(),row({clientId:"2"})];
  expect(inspectImageRows(rows,contexts).duplicates.has("2")).toBe(true);
  expect(buildImageGroups(rows,contexts)[0].changes).toHaveLength(1);
  const existing={...context,schedules:[{id:10,member_uid:1,date:"2026-11-12",start_time:"21:00",status:"방송" as const,title:null,created_at:null}]};
  expect(inspectImageRows([row()],new Map([["1:2026-11-12",existing]])).duplicates.has("1")).toBe(true);
});
const saved = (id: number, time: string, title: string) => ({
  id, member_uid: 1, date: "2026-11-12", start_time: time, title, status: "방송" as const, created_at: null,
});
const withSaved = (...schedules: ScheduleImageContext["schedules"]) => new Map([["1:2026-11-12", { expected: "snapshot", schedules }]]);

it("adds to an empty day, updates the only existing ID, and never creates on lookup failure", () => {
  expect(buildImageGroups([row()],contexts)[0].changes[0].id).toBeNull();
  expect(buildImageGroups([row()],withSaved(saved(10,"20:00","기존")))[0].changes[0].id).toBe(10);
  expect(() => buildImageGroups([row()],new Map())).toThrow("비교");
});
it("pairs distinct broadcasts by a unique time or title independently of their order", () => {
  const map=withSaved(saved(11,"22:00","게임"),saved(10,"21:00","라디오"));
  const inputs=[row({title:"새 제목"}),row({clientId:"2",startTime:"23:00",title:"게임"})];
  expect(buildImageGroups(inputs,map)[0].changes.map(c=>c.id)).toEqual([10,11]);
  expect(buildImageGroups([...inputs].reverse(),map)[0].changes.map(c=>c.id)).toEqual([11,10]);
});
it("blocks missing, tied and conflicting clues instead of picking the first existing ID", () => {
  const map=withSaved(saved(10,"20:00","라디오"),saved(11,"21:00","게임"),saved(12,"21:00","합방"));
  for(const input of [row({startTime:"22:00"}),row(),row({startTime:"20:00",title:"게임"})]) {
    expect(() => buildImageGroups([input],map)).toThrow("수정 대상");
  }
  expect(buildImageGroups([row({startTime:"22:00",title:"새 합방",recognized:{groupKey:"1:2026-11-12",startTime:"21:00",title:"합방"}})],map)[0].changes[0].id).toBe(12);
});
it("requires competing rows to be resolved and preserves selected unchanged schedules", () => {
  const map=withSaved(saved(10,"21:00","라디오"));
  for(const title of ["라디오","다른 변경"]) {
    const other=row({clientId:"2",title});
    expect(() => buildImageGroups([row(),other],map)).toThrow("수정 대상");
    expect(buildImageGroups([row(),{...other,selected:false}],map)[0].changes[0].id).toBe(10);
  }
});
it("allows_excluding_unresolved_rows_without_resolving_them and explicit_undecided_time_keeps_broadcast_status", () => {
  const groups=buildImageGroups([row({startTime:null,timeState:"undecided"}),row({clientId:"2",memberUid:null,selected:false})],contexts);
  expect(groups[0].changes).toMatchObject([{status:"방송",startTime:null}]);
});
it("blocks_mutually_exclusive_draft_rows_until_resolved", () => {
  expect(()=>buildImageGroups([row(),row({clientId:"2",status:"휴방"})],contexts)).toThrow("충돌");
});

it("protects selected unchanged broadcasts from exclusive rows in either order", () => {
  const map = withSaved(saved(10, "20:00", "라디오"), saved(11, "22:00", "게임"));
  const off = row({ startTime: null, status: "휴방", title: "라디오" });
  const game = row({ clientId: "2", startTime: "22:00", title: "게임" });
  for (const rows of [[off, game], [game, off]]) {
    expect(inspectImageRows(rows, map).incompatible).toEqual(new Set(["1", "2"]));
    expect(() => buildImageGroups(rows, map)).toThrow("상태가 충돌");
  }
  expect(buildImageGroups([{ ...off, selected: false }, game], map)).toEqual([]);
  expect(buildImageGroups([off, { ...game, selected: false }], map)[0].confirmedDeletedIds).toEqual([11]);
  const recovery = inspectImageRows([off], map, [game]);
  expect(() => buildImageGroups([off], map, recovery)).toThrow("상태가 충돌");
});

it("protects a selected existing broadcast while its time is incomplete", () => {
  const map = withSaved(saved(10, "20:00", "라디오"), saved(11, "22:00", "게임"));
  const off = row({ startTime: null, status: "휴방", title: "라디오" });
  const game = row({ clientId: "2", startTime: null, timeState: "unreadable", title: "게임" });
  const inspection = inspectImageRows([off, game], map);
  expect(inspection.targets.get(game.clientId)?.id).toBe(11);
  expect(inspection.unresolved.has(game.clientId)).toBe(true);
  expect(() => buildImageGroups([off, game], map)).toThrow("상태가 충돌");
  expect(() => buildImageGroups([row({ startTime: "23:00", title: "게임" }), game], map)).toThrow("수정 대상");
});

it.each(["2:2026-11-12", "1:2026-11-05"])("requires resolving different matches after moving from %s", groupKey => {
  const map = withSaved(saved(10, "20:00", "라디오"), saved(11, "22:00", "게임"));
  const moved = row({ startTime: "22:00", title: "게임 2부", recognized: { groupKey, startTime: "20:00", title: "라디오" } });
  const inspection = inspectImageRows([moved], map);
  expect(inspection.conflictingClues.has(moved.clientId)).toBe(true);
  expect(inspection.targets.has(moved.clientId)).toBe(false);
  expect(() => buildImageGroups([moved], map)).toThrow("수정 대상");
  const confirmed = { ...moved, recognized: { groupKey: "1:2026-11-12", startTime: moved.startTime, title: moved.title } };
  expect(buildImageGroups([{ ...confirmed, startTime: "23:00" }], map)[0].changes[0].id).toBe(11);
  expect(() => buildImageGroups([{ ...moved, startTime: "23:00" }], map)).toThrow("수정 대상");
});
