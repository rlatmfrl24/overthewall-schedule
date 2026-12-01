import type { ReactNode } from "react";
import { ArrowRight, ChevronDown, Clock3, Radio, Type, type LucideIcon } from "lucide-react";
import type { ScheduleDto } from "@contracts/schedules";
import { cn } from "@/shared/lib/utils";
import { Checkbox } from "@/shared/ui/checkbox";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import type { EditableImageRow } from "../model/schedule-image-draft";

const columns = "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-5 sm:grid-cols-[minmax(7.5rem,0.47fr)_minmax(0,1fr)_minmax(0,1.1fr)] sm:gap-x-8";
const control = "w-full min-w-0 text-base";
const changedControl = "border-amber-600 bg-amber-50 dark:border-amber-400/80 dark:bg-amber-400/10";

function ComparisonRow({ label, icon: Icon, existing, changed, children }: {
  label: string; icon: LucideIcon; existing: string; changed: boolean; children: ReactNode;
}) {
  return (
    <div role="row" className={cn(columns, "gap-y-1.5 border-t px-3 py-3 sm:px-5")}>
      <div role="rowheader" className="col-span-2 flex items-center gap-2 text-sm font-semibold sm:col-span-1 sm:pt-2 sm:text-base">
        <Icon className="size-4 shrink-0" aria-hidden="true" />{label}
        {changed && <span className="sr-only"> 변경됨</span>}
      </div>
      <div role="cell" className="min-w-0 whitespace-pre-wrap rounded-md bg-muted/60 px-2.5 py-2 text-base leading-6 wrap-anywhere tabular-nums sm:px-3 sm:text-lg">
        {existing}
      </div>
      <div role="cell" className="relative min-w-0">
        {changed && <ArrowRight aria-hidden="true" className="absolute -left-5 top-3 size-4 text-amber-700 sm:-left-6 dark:text-amber-300" />}
        {children}
      </div>
    </div>
  );
}

export function ScheduleImageComparison({ row, number, existing, locked, onChange }: {
  row: EditableImageRow; number: number; existing?: ScheduleDto; locked: boolean;
  onChange: (change: Partial<EditableImageRow>) => void;
}) {
  const isBroadcast = row.status === "방송";
  const statusChanged = Boolean(existing && row.status && row.status !== existing.status);
  const timeResolved = row.status !== null && (!isBroadcast || row.timeState === "undecided" || Boolean(row.startTime));
  const timeChanged = Boolean(existing && timeResolved && existing.start_time !== row.startTime);
  const titleChanged = Boolean(existing && (existing.title ?? "") !== (row.title ?? ""));
  const oldTime = existing?.start_time ?? (existing?.status === "방송" ? "시간 미정" : "해당 없음");

  return (
    <div role="table" aria-label={`일정 ${number} 비교`}>
      <div role="row" className={cn(columns, "border-t bg-muted/30 px-3 py-2.5 text-xs font-semibold text-muted-foreground sm:px-5 sm:text-sm")}>
        <span role="columnheader" className="sr-only sm:not-sr-only">항목</span>
        <span role="columnheader">기존 일정</span>
        <span role="columnheader">이미지에서 읽은 일정</span>
      </div>
      <ComparisonRow label="방송 상태" icon={Radio} existing={existing?.status ?? "—"} changed={statusChanged}>
        <Select disabled={locked} value={row.status ?? "unassigned"} onValueChange={value => {
          if (value === "방송") {
            onChange({ status: value, timeState: row.startTime ? "specified" : row.timeState === "undecided" ? "undecided" : "unreadable" });
          } else {
            onChange({ status: value === "unassigned" ? null : value as EditableImageRow["status"], startTime: null, timeState: "unreadable" });
          }
        }}>
          <SelectTrigger aria-label={`상태 ${number}`} className={cn(control, "data-[size=default]:h-11 sm:data-[size=default]:h-10", statusChanged && changedControl)}>
            <SelectValue placeholder="상태 선택" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unassigned">상태 선택</SelectItem>
            {(["방송", "휴방", "게릴라"] as const).map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}
          </SelectContent>
        </Select>
      </ComparisonRow>
      <ComparisonRow label="방송 시간" icon={Clock3} existing={existing ? oldTime : "—"} changed={timeChanged}>
        {isBroadcast ? <>
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" aria-label={`방송 시간 수정 ${number}, ${row.startTime ?? (row.timeState === "undecided" ? "시간 미정" : "시간 입력")}`}
                disabled={locked || row.timeState === "undecided"}
                className={cn(control, "h-11 justify-between px-2.5 tabular-nums sm:h-10 sm:px-3 sm:text-lg", timeChanged && changedControl)}>
                {row.startTime ?? (row.timeState === "undecided" ? "시간 미정" : "시간 입력")}<ChevronDown aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 space-y-2">
              <label className="grid gap-2 text-sm font-medium">방송 시간
                <Input type="time" aria-label={`시간 ${number}`} disabled={locked} value={row.startTime ?? ""} className="h-11"
                  onChange={event => onChange({ startTime: event.target.value || null, timeState: event.target.value ? "specified" : "unreadable" })} />
              </label>
            </PopoverContent>
          </Popover>
          <label className="inline-flex min-h-8 items-center gap-2 text-xs text-muted-foreground">
            <Checkbox aria-label={`시간 미정 ${number}`} disabled={locked} checked={row.timeState === "undecided"}
              onCheckedChange={checked => onChange(checked === true ? { timeState: "undecided", startTime: null } : { timeState: row.startTime ? "specified" : "unreadable" })} />
            시간 미정
          </label>
        </> : <span className="block py-2 text-sm text-muted-foreground">{row.status ? "해당 없음" : "상태 선택 필요"}</span>}
      </ComparisonRow>
      <ComparisonRow label="방송 제목" icon={Type} existing={existing ? existing.title || "제목 없음" : "—"} changed={titleChanged}>
        <Textarea aria-label={`제목 ${number}`} value={row.title ?? ""} maxLength={500} rows={1} disabled={locked}
          className={cn(control, "min-h-11 resize-y leading-6 md:text-lg", titleChanged && changedControl)}
          placeholder="방송 제목 입력" onChange={event => onChange({ title: event.target.value || null })} />
      </ComparisonRow>
    </div>
  );
}
