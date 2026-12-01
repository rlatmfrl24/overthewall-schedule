import { useScheduleInputModePreference } from "@/features/schedules";
import { Button } from "@/shared/ui/button";
import { ChoiceGroup } from "@/shared/ui/choice-group";

const inputModes = [
  { value: "single", label: "한 화면 입력" },
  { value: "stepper", label: "단계별 입력" },
] as const;

export function ScheduleInputModeSetting() {
  const preference = useScheduleInputModePreference();
  if (!preference) return null;

  const { mode, reading, saving, readFailed, failedMode, selectMode, reload } = preference;
  return (
    <div className="space-y-1.5 px-1">
      <ChoiceGroup
        label="일정 추가 방식"
        value={mode}
        options={inputModes}
        onValueChange={selectMode}
        disabled={reading || saving}
      />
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
