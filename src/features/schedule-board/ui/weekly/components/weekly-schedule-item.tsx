import { Ban, Clock3, Flame, Radio } from "lucide-react";
import type { CSSProperties } from "react";
import { cn, getContrastColor, hexToRgba } from "@/shared/lib/utils";
import type { ScheduleItem, ScheduleStatus } from "@/features/schedules";
import {
  offScheduleBadgeClassName,
  offScheduleCardClassName,
  scheduleEditFocusClassName,
} from "../../components/schedule-status-styles";

interface WeeklyScheduleItemProps {
  schedule: ScheduleItem;
  mainColor: string;
  onClick: () => void;
}

export const WeeklyScheduleItem = ({
  schedule,
  mainColor,
  onClick,
}: WeeklyScheduleItemProps) => {
  const isBroadcast = schedule.status === "방송";
  const isOff = schedule.status === "휴방";
  const accentTextColor = getContrastColor(mainColor);

  const rawTitle = schedule.title?.trim() ?? "";
  const isDuplicatedStatusTitle =
    !isBroadcast && rawTitle.length > 0 && rawTitle === schedule.status;

  const fallbackTitleByStatus: Record<ScheduleStatus, string> = {
    방송: "방송 예정",
    휴방: "오늘은 휴방입니다",
    게릴라: "게릴라 방송 예정",
    미정: "방송 시간 미정",
  };

  const displayTitle =
    rawTitle && !isDuplicatedStatusTitle
      ? rawTitle
      : fallbackTitleByStatus[schedule.status];

  const statusMeta =
    schedule.status === "방송"
      ? {
          label: "방송",
          icon: Radio,
          cardClassName: "border-[color:var(--weekly-broadcast-border)] bg-background/95 dark:border-[#626262] dark:bg-[#303030] dark:shadow-md",
          chipClassName: "",
        }
      : schedule.status === "휴방"
        ? {
            label: "휴방",
            icon: Ban,
            cardClassName: cn(
              offScheduleCardClassName,
              "dark:border-[#303030] dark:bg-card dark:shadow-none",
              "dark:hover:translate-y-0 dark:hover:bg-[#202020] dark:hover:shadow-none dark:active:scale-100",
            ),
            chipClassName: cn(offScheduleBadgeClassName, "dark:border-[#454545] dark:bg-transparent dark:text-neutral-300 dark:shadow-none"),
          }
        : schedule.status === "게릴라"
          ? {
              label: "게릴라",
              icon: Flame,
              cardClassName:
                "border-[color:var(--schedule-guerrilla-border)] bg-background/95 dark:border-[#414141] dark:bg-[#242424] dark:hover:-translate-y-px dark:hover:shadow-sm",
              chipClassName: "schedule-guerrilla-badge",
            }
          : {
              label: "미정",
              icon: Radio,
              cardClassName:
                "border-slate-200/90 bg-background/95 dark:border-[#454545] dark:bg-card/95",
              chipClassName:
                "border-transparent bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950",
            };
  const StatusIcon = statusMeta.icon;
  const displayTime = schedule.start_time ?? (!isOff ? "미정" : null);

  return (
    <button
      type="button"
      className={cn(
        "group/weekly-schedule flex min-h-[76px] w-full flex-1 flex-col gap-1.5 rounded-lg border p-2 text-left shadow-sm transition-all duration-200",
        "hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]",
        scheduleEditFocusClassName,
        statusMeta.cardClassName
      )}
      onClick={onClick}
      aria-label={`${schedule.status} ${displayTitle}${
        displayTime ? ` ${displayTime}` : ""
      }`}
      data-weekly-schedule-card="true"
      data-weekly-schedule-status={schedule.status}
      style={isBroadcast ? { "--weekly-broadcast-border": hexToRgba(mainColor, 0.4) } as CSSProperties : undefined}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {isBroadcast ? (
          <span
            className="inline-flex min-h-6 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-extrabold leading-none shadow-sm md:text-xs"
            style={{
              backgroundColor: mainColor,
              color: accentTextColor,
            }}
            data-weekly-schedule-status-chip="true"
          >
            <StatusIcon className="h-3 w-3 md:h-3.5 md:w-3.5" />
            {statusMeta.label}
          </span>
        ) : (
          <span
            className={cn(
              "inline-flex min-h-6 items-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-extrabold leading-none shadow-sm md:text-xs",
              statusMeta.chipClassName
            )}
            data-weekly-schedule-status-chip="true"
          >
            <StatusIcon className="h-3 w-3 md:h-3.5 md:w-3.5" />
            {statusMeta.label}
          </span>
        )}
        {displayTime && (
          <span
            className="inline-flex min-h-6 shrink-0 items-center gap-1 rounded-md border border-border/70 bg-muted/70 px-1.5 py-1 text-[11px] font-black leading-none text-foreground shadow-sm tabular-nums md:text-xs"
            data-weekly-schedule-time="true"
          >
            <Clock3 className="h-3 w-3 text-muted-foreground md:h-3.5 md:w-3.5" />
            {displayTime}
          </span>
        )}
      </div>
      <span
        className={cn(
          "line-clamp-2 text-[13px] font-black leading-[1.35] text-foreground md:text-sm",
          isOff && "dark:text-muted-foreground"
        )}
        data-weekly-schedule-title="true"
      >
        {displayTitle}
      </span>
    </button>
  );
};
