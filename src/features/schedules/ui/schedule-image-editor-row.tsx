import { useId } from "react";
import { Image as ImageIcon } from "lucide-react";
import type { Member } from "@/features/members";
import type { ScheduleImageContext } from "@contracts/schedule-image-import";
import { isScheduleMemberActive } from "@contracts/schedule-member-policy";
import { site } from "@/shared/config/site";
import { Button } from "@/shared/ui/button";
import type { ScheduleDto } from "@contracts/schedules";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { cn } from "@/shared/lib/utils";
import { imageGroupKey, type EditableImageRow } from "../model/schedule-image-draft";
import { ScheduleImageComparison } from "./schedule-image-comparison";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" });
const selectClass = "w-full min-w-0 data-[size=default]:h-11 sm:data-[size=default]:h-10";

export function ScheduleImageEditorRow({ row, index, members, context, existing, ambiguous, incompatible, conflictingClues, duplicate, unresolved, locked, isAdmin, sourceUrl, onChange, onMember }: {
  row: EditableImageRow; index: number; members: Member[]; context?: ScheduleImageContext; existing?: ScheduleDto; ambiguous: boolean;
  duplicate: boolean; unresolved: boolean; locked: boolean; isAdmin: boolean; sourceUrl?: string;
  incompatible: boolean; conflictingClues: boolean;
  onChange: (change: Partial<EditableImageRow>) => void; onMember: (uid: number | null) => void;
}) {
  const n = index + 1;
  const editDisabled = locked || !row.selected;
  const bodyId = useId();
  const member = members.find(m => m.uid === row.memberUid);
  const date = row.date ? new Date(row.date + "T00:00:00Z") : null;
  const dateLabel = date && Number.isFinite(date.getTime()) ? dateFormat.format(date) : "날짜 미정";
  const missing = [
    !row.memberUid && "멤버 선택", (!row.date || row.needsWeekConfirmation) && "날짜 확인",
    !row.status && "방송 상태 선택", row.status === "방송" && row.timeState !== "undecided" && !row.startTime && "시간 입력",
  ].filter(Boolean);
  const stateLabel = !row.selected ? "적용 제외" : incompatible ? "상태 충돌" : ambiguous ? "수정 대상 확인 필요" : duplicate ? "중복 제외" : unresolved ? "확인 필요" : !context ? "비교 전" : existing ? "기존 일정 수정" : "새 일정 추가";

  return (
    <section className={cn("min-w-0 rounded-xl border bg-card", !row.selected && "bg-muted/30")} aria-label={`일정 ${n}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-3 sm:px-5">
        <label className="inline-flex min-h-11 items-center px-1">
          <input type="checkbox" className="size-4 accent-primary" aria-label={`적용 선택 ${n}`} checked={row.selected}
            disabled={locked} onChange={event => onChange({ selected: event.target.checked })} />
        </label>
        <h3 className="min-w-0 flex-1 text-base font-semibold wrap-anywhere sm:text-2xl">
          {dateLabel} · {member?.name ?? "멤버 미정"}
        </h3>
        {stateLabel && <span className="text-xs font-medium text-muted-foreground">{stateLabel}</span>}
        {sourceUrl && <Button asChild variant="outline" size="sm" className="size-11 px-0 sm:h-9 sm:w-auto sm:px-3">
          <a href={sourceUrl} target="_blank" rel="noreferrer" title="원본 이미지 보기">
            <ImageIcon aria-hidden="true" /><span className="sr-only sm:not-sr-only">원본 이미지 보기</span>
          </a>
        </Button>}
      </div>
      <fieldset disabled={editDisabled} aria-label={`일정 ${n} 편집 항목`} className="min-w-0">
        <div className="grid gap-2 px-3 pb-4 sm:grid-cols-2 sm:px-5">
          <div className="space-y-1 text-sm">
            <label htmlFor={bodyId + "-member"}>멤버</label>
            <Select disabled={editDisabled} value={row.memberUid?.toString() ?? "unassigned"}
              onValueChange={value => onMember(value === "unassigned" ? null : Number(value))}>
              <SelectTrigger id={bodyId + "-member"} aria-label={`멤버 ${n}`} className={selectClass}><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="unassigned">멤버 확인</SelectItem>
                {members.map(m => <SelectItem key={m.uid} value={String(m.uid)}
                  disabled={!isAdmin && Boolean(row.date) && !isScheduleMemberActive(site.id, m.code, row.date!)}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <label className="grid gap-1 text-sm">날짜
            <Input aria-label={`날짜 ${n}`} type="date" disabled={editDisabled} value={row.date ?? ""} className="h-11 sm:h-10"
              onChange={event => onChange({ date: event.target.value || null, needsWeekConfirmation: false })} />
          </label>
        </div>
        <ScheduleImageComparison row={row} number={n} existing={existing} locked={editDisabled} onChange={onChange} />
        {incompatible && <p className="px-3 pb-3 text-sm text-destructive sm:px-5">같은 날의 휴방·게릴라는 다른 일정과 함께 적용할 수 없습니다. 한쪽의 적용 체크를 해제해주세요.</p>}
        {ambiguous && <div className="space-y-1 px-3 pb-3 text-sm sm:px-5">
          <p>수정 대상을 구분할 수 없습니다. 시간·제목이 일치하는지 확인하거나 겹치는 행의 적용 체크를 해제해주세요.</p>
          {conflictingClues && <>
            <p>변경한 멤버·날짜에서 원본 인식값과 보정값이 서로 다른 일정을 가리킵니다.</p>
            <Button type="button" variant="outline" size="sm" disabled={editDisabled}
              onClick={() => onChange({ recognized: { groupKey: imageGroupKey(row), startTime: row.startTime, title: row.title } })}>
              보정값으로 다시 비교
            </Button>
          </>}
          <ul className="list-disc pl-5 text-muted-foreground">{context?.schedules.map(s =>
            <li key={s.id}>{s.start_time ?? s.status} · {s.title || "제목 없음"}</li>)}</ul>
        </div>}
        {duplicate && !incompatible && !ambiguous && <p className="px-3 pb-3 text-sm text-muted-foreground sm:px-5">이미 있는 일정으로 적용에서 제외됩니다.</p>}
        {unresolved && row.selected && missing.length > 0 &&
          <p className="px-3 pb-3 text-sm text-destructive sm:px-5">{missing.join(" · ")}</p>}
      </fieldset>
    </section>
  );
}
