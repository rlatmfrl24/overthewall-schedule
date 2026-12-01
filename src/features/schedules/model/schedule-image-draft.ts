import type { ApplyScheduleImageGroup, ScheduleImageContext, ScheduleImageDraftRow } from "@contracts/schedule-image-import";
import { NON_BROADCAST_SCHEDULE_STATUSES, type ScheduleDto } from "@contracts/schedules";
type MatchFields = Pick<ScheduleImageDraftRow, "startTime" | "title">;
export type EditableImageRow = ScheduleImageDraftRow & { selected: boolean; recognized?: MatchFields & { groupKey: string } };
export const imageGroupKey = (row:{memberUid:number|null;date:string|null}) => `${row.memberUid}:${row.date}`;
const isDate = (date:string|null) => Boolean(date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date+"T00:00:00Z")) && new Date(date+"T00:00:00Z").toISOString().slice(0,10)===date);
const complete = (r:EditableImageRow) => r.memberUid !== null && isDate(r.date) && !r.needsWeekConfirmation && r.status !== null &&
  (r.status !== "방송" || r.timeState === "undecided" || r.timeState === "specified" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.startTime ?? ""));
function matchSchedule(schedules: ScheduleDto[], fields: MatchFields) {
  const times = fields.startTime ? schedules.filter(s => s.start_time === fields.startTime) : [];
  const title = fields.title?.trim();
  const titles = title ? schedules.filter(s => s.title?.trim() === title) : [];
  const candidates = times.length && titles.length ? times.filter(s => titles.includes(s)) : [...times, ...titles];
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function inspectImageRows(rows: EditableImageRow[], contexts: Map<string, ScheduleImageContext>, appliedRows: EditableImageRow[] = []) {
  const targets = new Map<string, ScheduleDto>();
  const duplicates = new Set<string>(), unresolved = new Set<string>(), ambiguous = new Set<string>();
  const seen = new Set<string>();
  const claims = new Map<string, string[]>();
  const selectedByGroup = new Map<string, { clientId: string; status: ScheduleDto["status"] | null }[]>();
  const incompatible = new Set<string>();
  const conflictingClues = new Set<string>();
  for (const row of rows) {
    const id = row.clientId;
    const groupKey = imageGroupKey(row);
    const schedules = contexts.get(groupKey)?.schedules ?? [];
    const exact = schedules.filter(s => s.status === row.status && s.start_time === row.startTime && (s.title ?? "") === (row.title ?? ""));
    const original = row.recognized && matchSchedule(schedules, row.recognized);
    const corrected = matchSchedule(schedules, row);
    const sameGroup = row.recognized?.groupKey === groupKey;
    const disagree = !sameGroup && original && corrected && original.id !== corrected.id;
    if (disagree) conflictingClues.add(id);
    const target = disagree ? undefined : exact[0] ?? (schedules.length === 1 ? schedules[0] :
      (sameGroup ? original : undefined) ?? corrected);
    if (target) targets.set(id, target);
    const isComplete = complete(row);
    if (!isComplete) unresolved.add(id);
    const key = JSON.stringify([row.memberUid, row.date, row.status, row.startTime, row.title ?? ""]);
    if (isComplete && (exact.length || seen.has(key))) duplicates.add(id);
    if (!row.selected || seen.has(key) || (!isComplete && (!target || row.needsWeekConfirmation))) continue;
    if (isComplete) seen.add(key);
    const selected = selectedByGroup.get(groupKey) ?? [];
    // An incomplete edit still reserves the existing schedule it identifies.
    selected.push({ clientId: id, status: isComplete ? row.status : target?.status ?? null });
    selectedByGroup.set(groupKey, selected);
    if (schedules.length && !target) ambiguous.add(id);
    // An unchanged row also claims its schedule. Another selected row must not overwrite it.
    if (!target) continue;
    for (const candidate of exact.length ? exact : [target]) {
      const targetKey = `${imageGroupKey(row)}:${candidate.id}`;
      const owners = claims.get(targetKey) ?? [];
      owners.push(id);
      claims.set(targetKey, owners);
    }
  }
  for (const owners of claims.values()) {
    if (owners.length < 2) continue;
    for (const id of owners) {
      if (!duplicates.has(id) && !unresolved.has(id)) ambiguous.add(id);
    }
  }
  // Applied rows stay checked and locked during partial-save recovery.
  for (const row of appliedRows) {
    const selected = selectedByGroup.get(imageGroupKey(row));
    if (selected && !selected.every(other => duplicates.has(other.clientId))) selected.push(row);
  }
  for (const selected of selectedByGroup.values()) {
    if (selected.length > 1 && selected.some(row => row.status !== "방송")) {
      for (const row of selected) incompatible.add(row.clientId);
    }
  }
  return { targets, duplicates, unresolved, ambiguous, incompatible, conflictingClues };
}
export function mapImageMember(rows:EditableImageRow[],id:string,memberUid:number|null) {
  const source=rows.find(r=>r.clientId===id)?.sourceMemberName;
  return rows.map(r=>r.clientId===id || Boolean(source) && r.sourceMemberName===source ? {...r,memberUid}:r);
}
export function confirmImageWeek(rows:EditableImageRow[],weekStart:string) {
  if(!isDate(weekStart))return rows;
  const monday=new Date(weekStart+"T00:00:00Z");monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
  return rows.map(r=>{
    if(!r.needsWeekConfirmation || r.weekday===null)return r;
    const date=new Date(monday);date.setUTCDate(date.getUTCDate()+r.weekday-1+r.dateShiftDays);
    return {...r,date:date.toISOString().slice(0,10),needsWeekConfirmation:false};
  });
}
export function buildImageGroups(rows:EditableImageRow[],contexts:Map<string,ScheduleImageContext>, inspection=inspectImageRows(rows,contexts)):ApplyScheduleImageGroup[] {
  const {targets,duplicates,unresolved,ambiguous,incompatible}=inspection, groups=new Map<string,ApplyScheduleImageGroup>();
  if (incompatible.size) throw new Error("같은 멤버·날짜의 일정 상태가 충돌합니다. 함께 적용할 수 없는 일정의 체크를 해제해주세요.");
  if (ambiguous.size) throw new Error("수정 대상을 구분할 수 없습니다. 표시된 일정의 시간·제목을 확인하거나 적용 체크를 해제해주세요.");
  for(const row of rows){
    if(!row.selected || duplicates.has(row.clientId) || unresolved.has(row.clientId))continue;
    const key=imageGroupKey(row), context=contexts.get(key);
    if(!context)throw new Error("기존 일정 비교를 먼저 완료해주세요.");
    const id=targets.get(row.clientId)?.id ?? null;
    let group=groups.get(key);
    if(!group){group={operationId:`${Date.now()}_${crypto.randomUUID()}`,memberUid:row.memberUid!,date:row.date!,expected:context.expected,changes:[],confirmedDeletedIds:[]};groups.set(key,group);}
    group.changes.push({clientId:row.clientId,id,startTime:row.status==="방송"?row.startTime:null,title:row.title,status:row.status!});
  }
  for(const [key,group] of groups){
    const retainedIds=new Set(group.changes.flatMap(c=>c.id===null?[]:[c.id]));
    group.confirmedDeletedIds=contexts.get(key)!.schedules.filter(s=>!retainedIds.has(s.id) && group.changes.some(c=>c.status!=="방송" || (NON_BROADCAST_SCHEDULE_STATUSES as readonly string[]).includes(s.status))).map(s=>s.id).sort((a,b)=>a-b);
  }
  return [...groups.values()];
}
