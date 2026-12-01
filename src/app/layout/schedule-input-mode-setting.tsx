import { useId } from "react";
import { useScheduleInputModePreference } from "@/features/schedules";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

const inputModes = [
  { value: "single", label: "한 화면 입력" },
  { value: "stepper", label: "단계별 입력" },
] as const;

export function ScheduleInputModeSetting() {
  const preference = useScheduleInputModePreference();
  const labelId = useId();
  if (!preference) return null;

  const { mode, reading, saving, readFailed, failedMode, selectMode, reload } = preference;
  return (
    <div className="space-y-1.5 px-1">
      <p id={labelId} className="text-xs font-medium text-muted-foreground">일정 추가 방식</p>
      <div role="group" aria-labelledby={labelId} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {inputModes.map(({ value, label }) => (
          <Button
            key={value}
            type="button"
            variant="ghost"
            aria-pressed={mode === value}
            disabled={reading || saving}
            className={cn(
              "h-11 rounded-md px-1 text-xs",
              mode === value ? "bg-background shadow-sm hover:bg-background" : "text-muted-foreground",
            )}
            onClick={() => { if (mode !== value || readFailed || failedMode) selectMode(value); }}
          >
            {label}
          </Button>
        ))}
      </div>
      {reading && <p role="status" className="text-xs text-muted-foreground">설정을 불러오는 중…</p>}
      {saving && <p role="status" className="text-xs text-muted-foreground">설정을 저장하는 중…</p>}
      {failedMode ? (
        <div className="space-y-1">
          <p role="alert" className="text-xs text-destructive">일정 추가 방식을 저장하지 못했어요.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => selectMode(failedMode)}>다시 저장</Button>
        </div>
      ) : readFailed && (
        <div className="space-y-1">
          <p role="status" className="text-xs text-muted-foreground">설정을 불러오지 못해 한 화면 입력을 사용해요.</p>
          <Button type="button" variant="outline" size="sm" onClick={reload}>다시 불러오기</Button>
        </div>
      )}
    </div>
  );
}
