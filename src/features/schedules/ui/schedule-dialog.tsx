import { useUnsavedChanges } from "@/shared/lib/unsaved-changes";
import { ConfirmActionDialog } from "@/shared/ui/confirm-action-dialog";
import { useState, useEffect, useRef } from "react";
import { format } from "date-fns";
import { cn } from "@/shared/lib/utils";
import type { Member } from "@/features/members";
import { site } from "@/shared/config/site";
import { DEFAULT_SCHEDULE_INPUT_MODE, type ScheduleInputMode } from "@contracts/schedule-input-mode";
import { isScheduleMemberActive } from "@contracts/schedule-member-policy";
import { NON_BROADCAST_SCHEDULE_STATUSES, SCHEDULE_SAVE_CONFLICT } from "@contracts/schedules";
import { fetchSchedulesByDate } from "../api/schedules";
import type { SaveScheduleResult, ScheduleItem, ScheduleStatus } from "../model/schedule";
import type { SaveScheduleInput } from "../use-cases/save-schedule";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { ChevronDownIcon, Trash2 } from "lucide-react";
import { Checkbox } from "@/shared/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/shared/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { Calendar } from "@/shared/ui/calendar";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import Stepper, { Step } from "@/shared/ui/stepper/Stepper";
import { SchedulePreviewCard } from "./schedule-preview-card";
import { ApiError, getContentWriteMessage } from "@/shared/api/client";

type ConfirmedSchedule = SaveScheduleInput & Required<Pick<SaveScheduleInput, "confirmedConflicts">>;

type TimeParts = {
  hour: string;
  minute: string;
};

const DEFAULT_TIME: TimeParts = { hour: "00", minute: "00" };
const LEGACY_UNSCHEDULED_STATUS: ScheduleStatus = "미정";
const EXCLUSIVE_STATUSES: ScheduleStatus[] = ["휴방", "게릴라"];
const STATUS_OPTIONS: ScheduleStatus[] = ["방송", ...EXCLUSIVE_STATUSES];
const QUICK_TIME_PRESET_GROUPS = [
  {
    label: "낮 시간대",
    times: [
      "07:00",
      "08:00",
      "09:00",
      "10:00",
      "11:00",
      "12:00",
      "13:00",
      "14:00",
    ] as const,
  },
  {
    label: "저녁 시간대",
    times: [
      "15:00",
      "16:00",
      "17:00",
      "18:00",
      "19:00",
      "20:00",
      "21:00",
      "22:00",
    ] as const,
  },
] as const;

interface ScheduleDialogProps {
  isAdmin?: boolean;
  inputMode?: ScheduleInputMode;
  resolveInputMode?: () => Promise<ScheduleInputMode>;
  onSubmit: (data: SaveScheduleInput) => Promise<SaveScheduleResult>;
  onDelete?: (id: number) => void | Promise<void>;
  members: Member[];
  initialDate?: Date;
  initialMemberUid?: number;
  schedule?: ScheduleItem | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const ScheduleDialog = ({
  isAdmin = false,
  inputMode = DEFAULT_SCHEDULE_INPUT_MODE,
  resolveInputMode,
  onSubmit,
  onDelete,
  members,
  initialDate,
  initialMemberUid,
  schedule,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: ScheduleDialogProps) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setIsOpen = setControlledOpen ?? setInternalOpen;
  const [step, setStep] = useState(1);
  const stepContent = useRef<HTMLDivElement>(null);
  const memberControl = useRef<HTMLButtonElement>(null);
  const singleSaveButton = useRef<HTMLButtonElement>(null);
  // React may receive a second submit before the busy buttons render.
  const submissionInFlight = useRef(false);
  const [unconfirmedSave, setUnconfirmedSave] = useState<{ formKey: string; data: ConfirmedSchedule } | null>(null);
  const recoveredScheduleId = useRef<number | undefined>(undefined);

  const [memberUid, setMemberUid] = useState<number | "">("");
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [date, setDate] = useState(
    initialDate ? new Date(initialDate) : new Date()
  );
  const [status, setStatus] = useState<ScheduleStatus>("방송");

  // Time picker states
  const [isTimeUndecided, setIsTimeUndecided] = useState(false);
  const [startHour, setStartHour] = useState("00");
  const [startMinute, setStartMinute] = useState("00");
  const [lastDecidedTime, setLastDecidedTime] = useState<TimeParts>(DEFAULT_TIME);

  const [title, setTitle] = useState("");
  const [formBaseline, setFormBaseline] = useState("");
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [impactConfirmOpen, setImpactConfirmOpen] = useState(false);
  const [impactSchedules, setImpactSchedules] = useState<ScheduleItem[]>([]);
  const [formError, setFormError] = useState("");
  const statusDrafts = useRef<Partial<Record<ScheduleStatus, {
    title: string;
    isTimeUndecided: boolean;
    hour: string;
    minute: string;
  }>>>({});
  const [pendingSubmitData, setPendingSubmitData] =
    useState<ConfirmedSchedule | null>(null);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isImpactChecking, setIsImpactChecking] = useState(false);

  // Keep the form layout stable while Radix plays the closing animation.
  const [isEditMode, setIsEditMode] = useState(Boolean(schedule));
  if (isOpen && isEditMode !== Boolean(schedule)) setIsEditMode(Boolean(schedule));
  // Resolve the account's current mode for each new add, then freeze it for that draft.
  const [opening, setOpening] = useState({
    isOpen,
    inputMode,
    waitingForMode: isOpen && !schedule && Boolean(resolveInputMode),
  });
  if (isOpen !== opening.isOpen) {
    setOpening(isOpen
      ? { isOpen, inputMode, waitingForMode: !schedule && Boolean(resolveInputMode) }
      : { ...opening, isOpen });
  }
  useEffect(() => {
    if (!isOpen || isEditMode || !opening.waitingForMode) return;
    let current = true;
    const finish = (mode: ScheduleInputMode) => {
      if (current) setOpening({ isOpen: true, inputMode: mode, waitingForMode: false });
    };
    void (resolveInputMode?.() ?? Promise.resolve(DEFAULT_SCHEDULE_INPUT_MODE))
      .then(finish, () => finish(DEFAULT_SCHEDULE_INPUT_MODE));
    return () => { current = false; };
  }, [isOpen, isEditMode, opening.waitingForMode, resolveInputMode]);
  const isLoadingAdd = !isEditMode && opening.waitingForMode;
  const isSingleAdd = !isEditMode && opening.inputMode === "single";
  const isReviewing = step === 4;
  const isBusy = isSubmitting || isImpactChecking;
  const isExclusiveStatus = (nextStatus: ScheduleStatus) =>
    EXCLUSIVE_STATUSES.includes(nextStatus);
  const selectedMember = members.find(member => member.uid === memberUid);
  const originalMember = members.find(member => member.uid === schedule?.member_uid);
  const activeOnDate = (member: Member | undefined, day: string) => isScheduleMemberActive(site.id, member?.code, day);
  const isPolicyException = !activeOnDate(selectedMember, format(date, "yyyy-MM-dd")) ||
    Boolean(schedule && !activeOnDate(originalMember, schedule.date));
  const canEdit = isAdmin || !isPolicyException;
  const validMember = memberUid !== "" && (isEditMode || Boolean(selectedMember));
  let memberError = "";
  if (hasAttemptedSubmit) {
    if (memberUid === "") memberError = "멤버를 선택해주세요.";
    else if (!isEditMode && (!canEdit || !validMember)) memberError = "선택한 날짜에 일정을 추가할 수 있는 멤버를 선택해주세요.";
  }
  const availableMembers = members.filter(member => isAdmin || activeOnDate(member, format(date, "yyyy-MM-dd")));
  const canSubmit = validMember && canEdit && !isBusy;
  const currentTimeValue = `${startHour}:${startMinute}`;
  const formKey = JSON.stringify([memberUid, format(date, "yyyy-MM-dd"), status, isTimeUndecided, startHour, startMinute, title]);
  const canDiscard = useUnsavedChanges(isOpen && Boolean(formBaseline) && formKey !== formBaseline);

  const parseTimeValue = (value: string): TimeParts | null => {
    const [rawHour, rawMinute] = value.split(":");
    if (!rawHour || rawMinute === undefined) return null;

    const hour = Number(rawHour);
    const minute = Number(rawMinute);
    if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

    return {
      hour: hour.toString().padStart(2, "0"),
      minute: minute.toString().padStart(2, "0"),
    };
  };

  const applyTime = (
    hour: string,
    minute: string,
    options?: { remember?: boolean }
  ) => {
    const normalizedHour = hour.padStart(2, "0").slice(-2);
    const normalizedMinute = minute.padStart(2, "0").slice(-2);

    setStartHour(normalizedHour);
    setStartMinute(normalizedMinute);

    if (options?.remember ?? true) {
      setLastDecidedTime({ hour: normalizedHour, minute: normalizedMinute });
    }
  };

  const handleStatusChange = (nextStatus: ScheduleStatus) => {
    if (isBusy || nextStatus === status) return;

    statusDrafts.current[status] = {
      title, isTimeUndecided, hour: startHour, minute: startMinute,
    };
    const draft = statusDrafts.current[nextStatus];
    setTitle(draft?.title ?? (isExclusiveStatus(nextStatus) ? nextStatus : ""));
    setIsTimeUndecided(draft?.isTimeUndecided ?? true);
    applyTime(draft?.hour ?? DEFAULT_TIME.hour, draft?.minute ?? DEFAULT_TIME.minute);
    setStatus(nextStatus);
  };

  useEffect(() => {
    if (schedule) {
      const normalizedStatus =
        schedule.status === LEGACY_UNSCHEDULED_STATUS ? "방송" : schedule.status;

      setMemberUid(schedule.member_uid);
      setDate(new Date(schedule.date));
      setStatus(normalizedStatus);

      if (schedule.start_time) {
        setIsTimeUndecided(false);
        const parsed = parseTimeValue(schedule.start_time.slice(0, 5));
        if (parsed) {
          applyTime(parsed.hour, parsed.minute);
        } else {
          applyTime(DEFAULT_TIME.hour, DEFAULT_TIME.minute);
        }
      } else {
        setIsTimeUndecided(true);
        setLastDecidedTime(DEFAULT_TIME);
        applyTime(DEFAULT_TIME.hour, DEFAULT_TIME.minute, { remember: false });
      }

      setTitle(
        schedule.status === LEGACY_UNSCHEDULED_STATUS ? "" : schedule.title || ""
      );
    } else if (isOpen) {
      // Initialize form when opening in "add" mode
      setMemberUid(initialMemberUid || "");
      setDate(initialDate ? new Date(initialDate) : new Date());
      setStatus("방송");
      setIsTimeUndecided(true);
      setLastDecidedTime(DEFAULT_TIME);
      applyTime(DEFAULT_TIME.hour, DEFAULT_TIME.minute, { remember: false });
      setTitle("");
    }
    if (isOpen) {
      setStep(1);
      const baseTime = schedule?.start_time ? parseTimeValue(schedule.start_time.slice(0, 5)) ?? DEFAULT_TIME : DEFAULT_TIME;
      setFormBaseline(JSON.stringify([
        schedule?.member_uid ?? (initialMemberUid || ""),
        format(schedule ? new Date(schedule.date) : initialDate ?? new Date(), "yyyy-MM-dd"),
        schedule && schedule.status !== LEGACY_UNSCHEDULED_STATUS ? schedule.status : "방송",
        !schedule?.start_time, baseTime.hour, baseTime.minute,
        schedule && schedule.status !== LEGACY_UNSCHEDULED_STATUS ? schedule.title || "" : "",
      ]));
      setHasAttemptedSubmit(false);
      setImpactConfirmOpen(false);
      setPendingSubmitData(null);
      setImpactSchedules([]);
      setFormError("");
      statusDrafts.current = {};
      setIsImpactChecking(false);
      setUnconfirmedSave(null);
      recoveredScheduleId.current = undefined;
    }
  }, [schedule, isOpen, initialDate, initialMemberUid]);

  useEffect(() => {
    if (isOpen && !isEditMode && !isLoadingAdd) {
      if (isSingleAdd) {
        // Return to the start of the scrollable body after each screen change.
        stepContent.current?.parentElement?.scrollTo?.({ top: 0 });
        stepContent.current?.focus({ preventScroll: true });
        return;
      }
      stepContent.current?.focus();
      stepContent.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [step, isOpen, isEditMode, isLoadingAdd, isSingleAdd]);

  const createSubmitData = (): SaveScheduleInput | null => {
    if (memberUid === "") return null;

    let finalStartTime: string | null = null;
    if (status === "방송" && !isTimeUndecided) {
      finalStartTime = `${startHour}:${startMinute}`;
    }

    return {
      id: recoveredScheduleId.current ?? schedule?.id,
      member_uid: Number(memberUid),
      date,
      status,
      start_time: finalStartTime,
      title,
    };
  };

  const findConflicts = async (data: SaveScheduleInput) => {
    const existing = await fetchSchedulesByDate(format(data.date, "yyyy-MM-dd"));
    // Match the save endpoint's conflict policy; other broadcasts can coexist.
    return existing.filter((item) =>
      item.member_uid === data.member_uid &&
      (data.status === "미정" || item.id !== data.id) &&
      (data.status !== "방송" || NON_BROADCAST_SCHEDULE_STATUSES.some(status => status === item.status))
    );
  };

  const persistConfirmed = async (data: ConfirmedSchedule, submittedFormKey: string) => {
    setIsSubmitting(true);
    setFormError("");
    try {
      const result = await onSubmit(data);
      setUnconfirmedSave(null);
      return result;
    } catch (error) {
      console.error(error);
      const uncertain = !(error instanceof ApiError) || error.status >= 500 || [408, 429].includes(error.status);
      // A lost response may follow a successful commit. Replay the exact confirmed request.
      const conflict = error instanceof ApiError && Object.values(SCHEDULE_SAVE_CONFLICT).some(code => code === error.code);
      const rejectedImpact = error instanceof ApiError &&
        (error.code === SCHEDULE_SAVE_CONFLICT.changed || error.code === SCHEDULE_SAVE_CONFLICT.inaccessible);
      const awaitingReceipt = uncertain || (data === unconfirmedSave?.data && !rejectedImpact);
      setUnconfirmedSave(awaitingReceipt ? { formKey: submittedFormKey, data } : null);
      setFormError(conflict ? error.message : getContentWriteMessage(error) ?? (awaitingReceipt
        ? "스케쥴 저장 결과를 확인하지 못했습니다. 입력 내용은 유지됩니다. 같은 요청을 다시 확인해주세요."
        : "스케쥴을 저장하지 못했습니다. 입력 내용은 유지됩니다."));
    } finally {
      setIsSubmitting(false);
      setPendingSubmitData(null);
    }
  };

  const submitSchedule = async (data: ConfirmedSchedule) => {
    if (await persistConfirmed(data, formKey)) setIsOpen(false);
  };

  const handleSubmit = async (confirmedRecovery = false) => {
    if (submissionInFlight.current || isBusy || (impactConfirmOpen && !confirmedRecovery) || !canSubmit) return;

    setHasAttemptedSubmit(true);
    const submitData = createSubmitData();
    if (!submitData) return;

    submissionInFlight.current = true;
    setFormError("");
    try {
      if (unconfirmedSave) {
        if (unconfirmedSave.formKey === formKey) {
          await submitSchedule(unconfirmedSave.data);
          return;
        }
        if (unconfirmedSave.data.confirmedConflicts.length > 0 && !confirmedRecovery) {
          setPendingSubmitData(unconfirmedSave.data);
          setImpactConfirmOpen(true);
          return;
        }
        // Resolve the original request before calculating the edited draft's deletion impact.
        const recovered = await persistConfirmed(unconfirmedSave.data, unconfirmedSave.formKey);
        if (!recovered) return;
        const id = recovered.scheduleId ?? unconfirmedSave.data.id;
        if (id == null) {
          setUnconfirmedSave(unconfirmedSave);
          setFormError("기존 저장 결과에서 일정 번호를 확인하지 못했습니다. 일정표를 다시 확인해주세요.");
          return;
        }
        recoveredScheduleId.current = id;
        submitData.id = id;
      }
      setIsImpactChecking(true);
      let conflicts: ScheduleItem[];
      try {
        conflicts = await findConflicts(submitData);
      } catch (error) {
        console.error("Failed to check schedule conflicts", error);
        setFormError("기존 일정의 영향을 확인하지 못했습니다. 입력 내용은 유지됩니다. 다시 조회해주세요.");
        return;
      } finally {
        setIsImpactChecking(false);
      }
      const confirmed: ConfirmedSchedule = {
        ...submitData,
        confirmedConflicts: conflicts
          .map(({ id, status, start_time, title }) => [id, status, start_time ?? null, title ?? null] as const)
          .sort(([left], [right]) => left - right),
      };
      if (conflicts.length > 0 || isExclusiveStatus(submitData.status)) {
        setPendingSubmitData(confirmed);
        setImpactSchedules(conflicts);
        setImpactConfirmOpen(true);
        return;
      }
      await submitSchedule(confirmed);
    } finally {
      submissionInFlight.current = false;
    }
  };

  const onConfirmImpactSubmit = async () => {
    if (!pendingSubmitData || isBusy || submissionInFlight.current) return;
    setImpactConfirmOpen(false);
    if (pendingSubmitData === unconfirmedSave?.data) {
      await handleSubmit(true);
      return;
    }
    submissionInFlight.current = true;
    try {
      await submitSchedule(pendingSubmitData);
    } finally {
      submissionInFlight.current = false;
    }
  };

  const handleDelete = () => {
    if (isBusy) return;
    if (schedule?.id && onDelete && !isSubmitting) {
      setDeleteConfirmOpen(true);
    }
  };

  const onConfirmDelete = async () => {
    if (!canEdit) return;
    if (schedule?.id && onDelete) {
      setIsSubmitting(true);
      try {
        await Promise.resolve(onDelete(schedule.id));
        if (!controlledOpen) {
          setIsOpen(false);
        }
      } catch (error) {
        console.error(error);
        setAlertMessage(getContentWriteMessage(error)??"스케쥴 삭제 중 오류가 발생했습니다.");
        setAlertOpen(true);
      } finally {
        setIsSubmitting(false);
      }
    }
    setDeleteConfirmOpen(false);
  };

  const handleDialogOpenChange = async (nextOpen: boolean) => {
    if (isBusy || submissionInFlight.current || (!nextOpen && !await canDiscard())) return;
    setIsOpen(nextOpen);
  };

  const changeStep = (next: number) => {
    if (isBusy || submissionInFlight.current) return;
    if (next > step) {
      setHasAttemptedSubmit(true);
      if (!canSubmit) {
        memberControl.current?.focus({ preventScroll: true });
        memberControl.current?.scrollIntoView?.({ block: "center" });
        return;
      }
    }
    setFormError("");
    setIsCalendarOpen(false);
    setStep(next);
  };
  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isEditMode && !isReviewing) changeStep(isSingleAdd ? 4 : step + 1);
    else void handleSubmit();
  };

  const recoveringPriorImpact = pendingSubmitData !== null && pendingSubmitData === unconfirmedSave?.data;
  const impactStatus = pendingSubmitData?.status;
  const impactMemberName =
    members.find((member) => member.uid === pendingSubmitData?.member_uid)?.name ||
    (pendingSubmitData ? `UID ${pendingSubmitData.member_uid}` : "");
  const impactDateLabel = pendingSubmitData?.date.toLocaleDateString("ko-KR");
  const dialogDescription = isEditMode
    ? "기존 스케쥴을 수정합니다. 삭제가 필요하면 하단 삭제 버튼을 사용하세요."
    : "새 스케쥴을 추가합니다.";
  const submitLabel = isImpactChecking
    ? "영향 계산 중..."
    : isSubmitting
      ? "저장 중..."
      : isEditMode
        ? "수정 저장"
        : "스케쥴 추가";

  const policyNotice = isPolicyException && (
    <p role="status" className="text-sm text-muted-foreground">{isAdmin
      ? "운영 종료 이후 예외 일정으로 공개됩니다."
      : "운영 종료 이후 일정은 관리자만 변경할 수 있습니다."}</p>
  );
  const basicFields = (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field className="gap-2">
        <FieldLabel htmlFor="schedule-member">멤버</FieldLabel>
        <Select
          disabled={isBusy}
          value={memberUid.toString()}
          onValueChange={(value) => setMemberUid(Number(value))}
        >
          <SelectTrigger
            ref={memberControl}
            className="w-full min-w-0 data-[size=default]:h-11 sm:data-[size=default]:h-9"
            id="schedule-member"
            aria-required="true"
            aria-invalid={Boolean(memberError)}
            aria-describedby={memberError ? "schedule-member-error" : undefined}
          >
            <SelectValue placeholder="멤버 선택" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {availableMembers.map((member) => (
                <SelectItem
                  key={member.uid}
                  value={member.uid.toString()}
                >
                  {member.oshi_mark && <span aria-hidden="true">{member.oshi_mark} </span>}{member.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <FieldError id="schedule-member-error">{memberError}</FieldError>
      </Field>
      <Field className="gap-2">
        <FieldLabel htmlFor="date">날짜</FieldLabel>
        <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              id="date"
              disabled={isBusy}
              className={cn(
                "h-11 w-full justify-between text-left font-normal sm:h-9",
                !date && "text-muted-foreground"
              )}
            >
              {date ? date.toLocaleDateString() : "날짜 선택"}
              <ChevronDownIcon className="h-4 w-4 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-auto overflow-hidden p-0"
            align="start"
          >
            <Calendar
              mode="single"
              selected={date}
              captionLayout="dropdown"
              onSelect={(date) => {
                if (!date) return;
                setDate(date);
                setIsCalendarOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </Field>
    </div>
  );
  const contentFields = (
    <>
      <Field className="gap-2">
        <FieldLabel>상태</FieldLabel>
        <div
          role="group"
          aria-label="스케쥴 상태"
          className="grid w-full grid-cols-3 gap-2"
        >
          {STATUS_OPTIONS.map((option) => (
            <Button
              key={option}
              type="button"
              disabled={isBusy}
              variant={status === option ? "default" : "outline"}
              aria-pressed={status === option}
              className="h-11 justify-center sm:h-9"
              onClick={() => handleStatusChange(option)}
            >
              {option}
            </Button>
          ))}
        </div>
      </Field>
      <Field className="gap-2">
        <FieldLabel htmlFor="schedule-title">제목</FieldLabel>
        <Textarea
          id="schedule-title"
          disabled={isBusy}
          value={title}
          placeholder="방송 내용을 입력해주세요"
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
    </>
  );
  const timeFields = status === "방송" ? (
        <Field className="gap-2">
          <div className="flex items-center justify-between gap-3">
            <FieldLabel>시간</FieldLabel>
            <div className="flex min-h-8 items-center gap-2">
            <Checkbox
              id="time-undecided"
              disabled={isBusy}
              checked={isTimeUndecided}
              onCheckedChange={(checked) => {
                const undecided = checked === true;
                setIsTimeUndecided(undecided);
                if (undecided) {
                  setLastDecidedTime({ hour: startHour, minute: startMinute });
                } else {
                  applyTime(lastDecidedTime.hour, lastDecidedTime.minute);
                }
              }}
            />
            <label htmlFor="time-undecided" className="cursor-pointer text-sm">시간 미정</label>
            </div>
          </div>
          {isTimeUndecided ? (
            <FieldDescription className="text-xs">아직 정해지지 않았어요. 시간 없이 등록할 수 있어요.</FieldDescription>
          ) : (
            <div className="space-y-2">
              <label htmlFor="schedule-time" className="sr-only">방송 시작 시간</label>
              <Input id="schedule-time" className="h-11 sm:h-9" type="time" disabled={isBusy}
                value={currentTimeValue}
                onChange={(e) => {
                  const parsed = parseTimeValue(e.target.value);
                  if (parsed) applyTime(parsed.hour, parsed.minute);
                }} />
            </div>
          )}
          <div className="hidden sm:block">
            <p className="text-xs font-medium text-muted-foreground">빠른 시간 선택</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {QUICK_TIME_PRESET_GROUPS.map((group) => (
                <div key={group.label} className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">{group.label}</p>
                  <div className="grid grid-cols-4 gap-2">
                    {group.times.map((preset) => (
                      <Button key={preset} type="button" size="sm"
                        className="w-full justify-center px-1"
                        variant={!isTimeUndecided && preset === currentTimeValue ? "default" : "outline"}
                        aria-pressed={!isTimeUndecided && preset === currentTimeValue}
                        disabled={isBusy}
                        onClick={() => {
                          const parsed = parseTimeValue(preset);
                          if (!parsed) return;
                          setIsTimeUndecided(false);
                          applyTime(parsed.hour, parsed.minute);
                        }}>{preset}</Button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Field>
  ) : !isEditMode && !isSingleAdd ? <Field className="gap-2"><FieldLabel>방송 시간</FieldLabel><p className="rounded-md border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">해당 없음</p></Field> : null;
  const reviewSummary = (
    <section aria-label="저장할 일정" className="space-y-4">
      <dl className="grid grid-cols-2 gap-4">
        <div><dt className="text-xs text-muted-foreground">멤버</dt><dd className="mt-1 text-sm font-medium">{selectedMember?.name ?? ("UID " + memberUid)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">날짜</dt><dd className="mt-1 text-sm font-medium">{format(date, "yyyy-MM-dd")}</dd></div>
      </dl>
      <SchedulePreviewCard status={status} title={title} startTime={isTimeUndecided ? null : currentTimeValue} mainColor={selectedMember?.main_color} />
    </section>
  );
  const errorNotice = formError && (
    <div role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive space-y-2">
      <p>{formError}</p>
      <Button type="submit" variant="outline" disabled={!canSubmit}>
        {unconfirmedSave?.formKey === formKey ? "저장 다시 확인" : "다시 조회하고 저장"}
      </Button>
    </div>
  );
  const editFooter = (
    <DialogFooter className="sticky -bottom-4 flex-col gap-3 bg-background pt-2 sm:-bottom-5 sm:flex-row sm:items-center sm:justify-end sm:gap-4">
      {isEditMode && onDelete ? (
        <Button
          type="button"
          variant="destructive"
          className="h-11 sm:mr-auto sm:h-9"
          disabled={isBusy || !canEdit}
          onClick={handleDelete}
        >
          <Trash2 className="size-4" />
          스케쥴 삭제
        </Button>
      ) : null}
      <div className="flex w-full gap-2 sm:w-auto sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="h-11 flex-1 sm:h-9 sm:flex-none"
          disabled={isBusy}
          onClick={() => handleDialogOpenChange(false)}
        >
          취소
        </Button>
        <Button type="submit" className="h-11 flex-[2] sm:h-9 sm:flex-none" disabled={!canSubmit}>
          {submitLabel}
        </Button>
      </div>
    </DialogFooter>
  );

  return (
    <Dialog open={isOpen} onOpenChange={handleDialogOpenChange}>
      <DialogContent closeLabel="닫기" className={cn(
        isEditMode ? "max-h-[calc(100dvh-2rem)] gap-4 p-4 sm:max-w-xl sm:p-5" : "w-[calc(100vw-1rem)] max-h-[calc(100dvh-1rem)] gap-3 p-3 sm:max-w-2xl sm:p-4",
        isSingleAdd && !isLoadingAdd ? "grid-rows-[auto_minmax(0,1fr)] overflow-hidden" : "overflow-y-auto",
      )}>
        <DialogHeader className="text-left pr-6">
          <DialogTitle>{isEditMode ? "스케쥴 수정" : "스케쥴 추가"}</DialogTitle>
          <DialogDescription className="sr-only">{dialogDescription}</DialogDescription>
        </DialogHeader>
        {!isLoadingAdd && !isSingleAdd && policyNotice}
        {isLoadingAdd ? <>
          <p role="status" className="px-1 text-sm text-muted-foreground">일정 추가 방식을 불러오는 중…</p>
          <DialogFooter className="flex-row justify-end">
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => void handleDialogOpenChange(false)}>
              취소
            </Button>
          </DialogFooter>
        </> :
        <form onSubmit={handleFormSubmit} aria-busy={isBusy} className={isSingleAdd ? "flex min-h-0 flex-col" : undefined}>
          {isEditMode ? <FieldGroup className="gap-4">{basicFields}{contentFields}{timeFields}{errorNotice}{editFooter}</FieldGroup> :
            isSingleAdd ? <>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div
                  ref={stepContent}
                  tabIndex={-1}
                  role="group"
                  aria-label={isReviewing ? "저장 확인" : "일정 정보 입력"}
                  className="space-y-3 px-1 pt-1 pb-4 outline-none"
                >
                  {policyNotice}
                  {isReviewing ? reviewSummary : (
                    <FieldGroup className="gap-4">{basicFields}{contentFields}{timeFields}</FieldGroup>
                  )}
                </div>
              </div>
              <div className="shrink-0 space-y-3 border-t pt-3">
                {errorNotice}
                <DialogFooter className="flex-row justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 flex-1 sm:h-9 sm:flex-none"
                    disabled={isBusy}
                    onClick={isReviewing ? () => changeStep(1) : () => void handleDialogOpenChange(false)}
                  >
                    {isReviewing ? "입력 수정" : "취소"}
                  </Button>
                  <Button
                    ref={isReviewing ? singleSaveButton : undefined}
                    type="submit"
                    className="h-11 flex-[2] sm:h-9 sm:flex-none"
                    disabled={isReviewing ? !canSubmit : isBusy}
                  >
                    {isReviewing ? submitLabel : "저장 내용 확인"}
                  </Button>
                </DialogFooter>
              </div>
            </> :
            <Stepper currentStep={step} onStepChange={changeStep} onFinalStepCompleted={() => void handleSubmit()}
              stepNavigationLabel="스케쥴 추가 단계" stepLabels={["기본 정보", "일정 내용", "방송 시간", "저장 확인"]}
              allowStepClick={next => next <= step} disableStepIndicators={isBusy}
              backButtonText="이전" nextButtonText={step === 1 ? "일정 내용 입력" : step === 2 ? "방송 시간 입력" : "저장 내용 확인"}
              completeButtonText={submitLabel} backButtonProps={{ disabled: isBusy }} nextButtonProps={{ disabled: isBusy || (isReviewing && !canSubmit) }}
              footerClassName="sticky -bottom-3 z-10 -mx-3 -mb-3 border-t border-border bg-background px-3 pb-3 sm:-bottom-4 sm:-mx-4 sm:-mb-4 sm:px-4 sm:pb-4"
              footerContent={errorNotice ? <div className="mb-3">{errorNotice}</div> : undefined}
            >
              <Step>
                <div ref={stepContent} tabIndex={-1} role="group" aria-label="기본 정보" className="pb-6 outline-none">{basicFields}</div>
              </Step>
              <Step>
                <div ref={stepContent} tabIndex={-1} role="group" aria-label="일정 내용" className="pb-6 outline-none"><FieldGroup className="gap-4">{contentFields}</FieldGroup></div>
              </Step>
              <Step>
                <div ref={stepContent} tabIndex={-1} role="group" aria-label="방송 시간" className="pb-6 outline-none">{timeFields}</div>
              </Step>
              <Step>
                <div ref={stepContent} tabIndex={-1} role="group" aria-label="저장 확인" className="pb-6 outline-none">
                  {reviewSummary}
                </div>
              </Step>
            </Stepper>}
        </form>}
      </DialogContent>

      <AlertDialog open={alertOpen} onOpenChange={setAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>알림</AlertDialogTitle>
            <AlertDialogDescription>{alertMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setAlertOpen(false)}>
              확인
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ConfirmActionDialog open={impactConfirmOpen}
        onOpenChange={(open) => { setImpactConfirmOpen(open); if (!open) setPendingSubmitData(null); }}
        restoreFocusTo={singleSaveButton.current}
        title={recoveringPriorImpact ? "이전 저장의 삭제 영향 다시 확인" : impactSchedules.length ? `기존 일정 ${impactSchedules.length}건 삭제 확인` : "스케쥴 저장 확인"}
        confirmLabel={recoveringPriorImpact ? "이전 삭제 포함 저장 다시 요청" : impactSchedules.length ? "삭제 후 저장" : `${impactStatus ?? "일정"} 저장`}
        destructive={impactSchedules.length > 0} isProcessing={isSubmitting}
        onConfirm={() => void onConfirmImpactSubmit()}
        description={<div className="space-y-2">
          <p><strong>{impactMemberName}</strong> · <strong>{impactDateLabel}</strong></p>
          {recoveringPriorImpact && <p>이전 요청이 아직 반영되지 않았다면 아래 일정이 삭제됩니다. 이전 결과를 확인한 뒤 수정한 입력의 영향을 다시 조회합니다.</p>}
          {impactSchedules.length ? <>
            <p>{impactStatus} 일정으로 저장하면 아래 일정이 삭제됩니다.</p>
            <ul className="max-h-48 overflow-y-auto list-disc pl-5 space-y-1">
              {impactSchedules.map((item) => <li key={item.id}>
                {item.start_time?.slice(0, 5) ?? "시간 미정"} · {item.title || item.status} ({item.status})
              </li>)}
            </ul>
          </> : <p>기존 일정 변경 없음 · {impactStatus} 일정을 저장합니다.</p>}
        </div>} />
      <ConfirmActionDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}
        title="삭제 확인" description="이 스케쥴을 삭제합니다. 삭제 후에는 되돌릴 수 없습니다."
        confirmLabel="삭제" destructive isProcessing={isSubmitting} onConfirm={() => void onConfirmDelete()} />
    </Dialog>
  );
};
