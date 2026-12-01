import { DateNavigation } from "@/shared/ui/date-navigation";
import {
  fetchLiveStatusDiagnostics,
  fetchLiveStatusesForMembersWithMeta,
  extractChzzkChannelId,
  extractChzzkChannelIdFromText,
  type ChzzkLiveStatusMap,
} from "@/features/chzzk";
import {
  deleteSchedule,
  ScheduleDialog,
  ScheduleAddMenu,
  useScheduleInputModePreference,
  type ScheduleItem,
  type ScheduleStatus,
} from "@/features/schedules";
import {
  isNoticeVisibleOnDate,
  NoticeBanner,
} from "@/features/notices";
import { formatDDayLabel, getDDaysForDate } from "@/features/ddays";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CardMember } from "./card-member";
import { CardMemberCompact } from "./card-member-compact";
import { CardMemberSkeleton } from "./card-member-skeleton";
import { LuvDiaMemberCard, LuvDiaMemberCardSkeleton } from "./luvdia-member-card";
import { RecoveryPet } from "./recovery-pet";
import { format, addDays, subDays, isSameDay } from "date-fns";
import {
  CalendarDays,
  Copy,
  List,
  Download,
  ChevronDown,
  Loader2,
  Info,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { ChronologicalScheduleList } from "./chronological-schedule-list";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import {
  cn,
  getContrastColor,
} from "@/shared/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shared/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { useScheduleBoard } from "../../queries/use-schedule-board";
import { fetchActiveMembers } from "@/features/members";
import { useAdminLiveScheduleAutoFill } from "../../use-cases/use-admin-live-schedule-auto-fill";
import { queryKeys } from "@/shared/query/query-keys";
import { useScheduleSaveFeedback } from "../../queries/use-schedule-save-feedback";
import { ScheduleUpdatedAt } from "../components/schedule-updated-at";
import { readSnapshotFonts, forceSystemSnapshotFonts } from "./snapshot/snapshot-fonts";
import { getSnapshotUrl, getSnapshotFilename, type SnapshotDesign } from "./snapshot/snapshot-options";

type LiveDebugRow = {
  memberUid: number;
  memberName: string;
  channelId: string;
  status: string | null;
  httpStatus: number | null;
  cacheHit: boolean | null;
  cacheAgeMs: number | null;
  fetchedAt: number | null;
  staleCacheUsed: boolean | null;
};

type DailyScheduleProps = {
  isAdmin?: boolean;
  enableAdminLiveScheduleAutoFill?: boolean;
};

export const DailySchedule = ({
  isAdmin = false,
  enableAdminLiveScheduleAutoFill = false,
}: DailyScheduleProps) => {
  const queryClient = useQueryClient();
  const scheduleSave = useScheduleSaveFeedback();
  const inputModePreference = useScheduleInputModePreference();
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(
    null,
  );
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [initialMemberUid, setInitialMemberUid] = useState<number | null>(null);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMessage, setAlertMessage] = useState("");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [isSnapshotProcessing, setIsSnapshotProcessing] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "timeline">("grid");
  const [showLiveDebug, setShowLiveDebug] = useState(false);
  const isLiveDebug = useMemo(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("liveDebug") === "1";
  }, []);
  const currentDateString = format(currentDate, "yyyy-MM-dd");
  useSiteContentDate(currentDateString);
  const {
    board,
    members,
    ddays,
    notices,
    schedules,
    loading: isScheduleBoardLoading,
    hasLoaded,
  } = useScheduleBoard(currentDateString, currentDateString);
  const isToday = isSameDay(currentDate, new Date());
  const editorMembers = useQuery({
    queryKey: queryKeys.members.active(), queryFn: fetchActiveMembers,
    enabled: isEditDialogOpen && site.id === "luvdia",
  });
  const liveChannelIdsKey = useMemo(() => {
    const channelIds = new Set<string>();
    for (const member of members) {
      const channelId = extractChzzkChannelId(member.url_chzzk);
      if (channelId) channelIds.add(channelId);
    }
    for (const schedule of schedules) {
      if (schedule.status !== "방송" && schedule.status !== "게릴라") continue;
      const channelId = extractChzzkChannelIdFromText(schedule.title);
      if (channelId) channelIds.add(channelId);
    }
    return Array.from(channelIds).sort().join(",");
  }, [members, schedules]);
  const liveSchedulesKey = useMemo(
    () =>
      schedules
        .map((schedule) =>
          [
            schedule.id,
            schedule.member_uid,
            schedule.status,
            schedule.title ?? "",
          ].join(":"),
        )
        .sort()
        .join("|"),
    [schedules],
  );
  const liveStatusEnabled =
    isToday && members.length > 0 && liveChannelIdsKey.length > 0;
  const liveStatusQuery = useQuery({
    queryKey: queryKeys.liveStatus.statuses(liveChannelIdsKey, liveSchedulesKey),
    queryFn: () => fetchLiveStatusesForMembersWithMeta(members, { schedules }),
    enabled: liveStatusEnabled,
    refetchInterval: liveStatusEnabled ? 60_000 : false,
    refetchIntervalInBackground: false,
    networkMode: "online",
  });
  const liveDiagnosticsQuery = useQuery({
    queryKey: queryKeys.liveStatus.diagnostics(
      liveChannelIdsKey,
      liveSchedulesKey,
    ),
    queryFn: () => fetchLiveStatusDiagnostics(members, { schedules }),
    enabled: liveStatusEnabled && isLiveDebug,
    refetchInterval: liveStatusEnabled && isLiveDebug ? 60_000 : false,
  });
  useAdminLiveScheduleAutoFill({
    enabled: enableAdminLiveScheduleAutoFill && isToday,
    sourceReady: Boolean(liveStatusQuery.data) && !liveStatusQuery.isFetching,
    snapshotReceivedAt: liveStatusQuery.dataUpdatedAt,
    snapshotVersion: liveStatusQuery.data?.snapshotVersion ?? null,
    members,
    schedules,
  });

  const SNAPSHOT_TIMEOUT = 12_000;

  useEffect(() => {
    if (isLiveDebug) {
      setShowLiveDebug(true);
    }
  }, [isLiveDebug]);

  const handleToggleView = () => {
    setViewMode((prev) => (prev === "grid" ? "timeline" : "grid"));
  };

  const handlePrevDay = () => setCurrentDate((prev) => subDays(prev, 1));
  const handleNextDay = () => setCurrentDate((prev) => addDays(prev, 1));
  const handleToday = () => setCurrentDate(new Date());

  const liveStatuses: ChzzkLiveStatusMap = isToday
    ? liveStatusQuery.data?.statuses ?? {}
    : {};
  const liveDebugRows = useMemo<LiveDebugRow[]>(() => {
    const diagnostics = liveDiagnosticsQuery.data;
    if (!diagnostics) return [];
    const memberMap = new Map(members.map((member) => [member.uid, member]));
    return diagnostics.items.flatMap((item) => {
      const memberUids = diagnostics.channelToMembers[item.channelId] || [];
      if (memberUids.length === 0) return [];
      return memberUids.map((memberUid) => {
        const member = memberMap.get(memberUid);
        return {
          memberUid,
          memberName: member?.name || `UID:${memberUid}`,
          channelId: item.channelId,
          status: item.content?.status ?? null,
          httpStatus: item.debug?.httpStatus ?? null,
          cacheHit: item.debug?.cacheHit ?? null,
          cacheAgeMs: item.debug?.cacheAgeMs ?? null,
          fetchedAt: item.debug?.fetchedAt ?? null,
          staleCacheUsed: item.debug?.staleCacheUsed ?? null,
        };
      });
    });
  }, [liveDiagnosticsQuery.data, members]);
  const liveDebugUpdatedAt = liveDiagnosticsQuery.data?.updatedAt ?? null;

  const schedulesByMemberUid = useMemo(() => {
    const grouped = new Map<number, ScheduleItem[]>();
    for (const schedule of schedules) {
      const existing = grouped.get(schedule.member_uid);
      if (existing) {
        existing.push(schedule);
      } else {
        grouped.set(schedule.member_uid, [schedule]);
      }
    }
    return grouped;
  }, [schedules]);

  const ddayForToday = getDDaysForDate(ddays, currentDate);
  const visibleNotices = useMemo(
    () => notices.filter((notice) => isNoticeVisibleOnDate(notice)),
    [notices],
  );
  const hasDailyContextRow =
    ddayForToday.length > 0 || visibleNotices.length > 0;
  const isDailyScheduleLoading = isScheduleBoardLoading || !hasLoaded;

  const handleSaveSchedule = async (data: {
    id?: number;
    member_uid: number;
    date: Date;
    start_time: string | null;
    title: string;
    status: ScheduleStatus;
  }) => {
    await scheduleSave.save(data);
    setIsEditDialogOpen(false);
    setEditingSchedule(null);
  };

  const handleDeleteSchedule = async (id: number) => {
    try {
      await deleteSchedule(id);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.schedules.all,
      });
      setEditingSchedule(null);
      setIsEditDialogOpen(false);
    } catch (e) {
      console.error(e);
      setAlertMessage("스케쥴 삭제 실패");
      setAlertOpen(true);
    }
  };

  const openEditScheduleDialog = (schedule: ScheduleItem) => {
    setEditingSchedule(schedule);
    setInitialMemberUid(null);
    setIsEditDialogOpen(true);
  };

  const handleScheduleClick = (schedule: ScheduleItem) => {
    openEditScheduleDialog(schedule);
  };

  const createSnapshotBlob = async (design: SnapshotDesign) => {
    if (typeof window === "undefined") {
      throw new Error("snapshot-window-missing");
    }

    const waitForSnapshotReady = async (doc: Document) => {
      const start = Date.now();
      while (Date.now() - start < SNAPSHOT_TIMEOUT) {
        const node = doc.querySelector<HTMLElement>(
          "[data-snapshot-ready='true']",
        );
        if (node) return node;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error("snapshot-ready-timeout");
    };

    const date = format(currentDate, "yyyy-MM-dd");
    const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
    const snapshotUrl = `${getSnapshotUrl(date, viewMode, theme, design)}&t=${Date.now()}`;

    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.left = "-10000px";
    iframe.style.top = "0";
    iframe.style.width = "2000px";
    iframe.style.height = "2000px";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    iframe.style.border = "0";

    document.body.appendChild(iframe);

    try {
      const loadPromise = new Promise<void>((resolve, reject) => {
        iframe.addEventListener("load", () => resolve(), { once: true });
        iframe.addEventListener(
          "error",
          () => reject(new Error("snapshot-iframe-load-failed")),
          { once: true },
        );
      });

      iframe.src = snapshotUrl;
      await loadPromise;

      const doc = iframe.contentDocument;
      if (!doc) {
        throw new Error("snapshot-iframe-doc-missing");
      }

      let targetNode = await waitForSnapshotReady(doc);

      const images = Array.from(doc.images);
      await Promise.all(
        images.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) {
                resolve();
                return;
              }
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }),
        ),
      );

      const backgroundColor = getComputedStyle(targetNode).backgroundColor;
      const pixelRatio = Math.max(2, window.devicePixelRatio || 1);

      const { toPng } = await import("html-to-image");
      let fontState = readSnapshotFonts(targetNode);
      const capture = () => toPng(targetNode, {
        cacheBust: true,
        fontEmbedCSS: fontState.css,
        width: targetNode.scrollWidth,
        height: targetNode.scrollHeight,
        canvasWidth: targetNode.scrollWidth,
        canvasHeight: targetNode.scrollHeight,
        backgroundColor,
        pixelRatio,
      });
      let dataUrl: string;
      try {
        dataUrl = await capture();
      } catch (error) {
        if (fontState.mode === "system") throw error;
        forceSystemSnapshotFonts(targetNode);
        targetNode = await waitForSnapshotReady(doc);
        fontState = readSnapshotFonts(targetNode);
        dataUrl = await capture();
      }

      const response = await fetch(dataUrl);
      if (!response.ok) {
        throw new Error("snapshot-response-failed");
      }
      return { blob: await response.blob(), systemFonts: fontState.mode === "system" };
    } finally {
      iframe.remove();
    }
  };

  const handleCopySnapshot = async (design: SnapshotDesign = "poster") => {
    if (
      typeof window === "undefined" ||
      !navigator.clipboard ||
      typeof ClipboardItem === "undefined"
    ) {
      setAlertMessage("현재 환경에서 일정표 복사를 지원하지 않습니다.");
      setAlertOpen(true);
      return;
    }

    setIsSnapshotProcessing(true);

    try {
      const { blob, systemFonts } = await createSnapshotBlob(design);
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);

      setAlertMessage(systemFonts ? "시스템 폰트로 스케쥴 일정표를 클립보드에 복사했습니다." : "스케쥴 일정표를 클립보드에 복사했습니다.");
      setAlertOpen(true);
    } catch (error) {
      console.error("Failed to copy snapshot", error);
      setAlertMessage("일정표 복사 실패");
      setAlertOpen(true);
    } finally {
      setIsSnapshotProcessing(false);
    }
  };

  const handleDownloadSnapshot = async (design: SnapshotDesign = "poster") => {
    setIsSnapshotProcessing(true);

    try {
      const { blob, systemFonts } = await createSnapshotBlob(design);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = getSnapshotFilename(format(currentDate, "yyyy-MM-dd"), viewMode, design, site);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setAlertMessage(systemFonts ? "시스템 폰트로 스케쥴 일정표를 다운로드했습니다." : "스케쥴 일정표를 다운로드했습니다.");
      setAlertOpen(true);
    } catch (error) {
      console.error("Failed to download snapshot", error);
      setAlertMessage("일정표 다운로드 실패");
      setAlertOpen(true);
    } finally {
      setIsSnapshotProcessing(false);
    }
  };

  return (
    <div className="group/daily relative flex min-h-0 flex-col flex-1 w-full bg-background">
      <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="container mx-auto flex flex-col pt-6 pb-24 px-3 sm:py-8 sm:px-6 lg:px-8 group-has-[[data-recovery-pet-expanded=true]]/daily:pb-[calc(12rem+env(safe-area-inset-bottom))]">
        <div
          className="flex flex-col gap-4 sm:gap-6"
          data-daily-main-stack="true"
        >
          {/* Header Section */}
          <div
            aria-label="Daily Schedule Header"
            className="flex flex-col lg:flex-row items-center justify-between gap-4 sm:gap-6"
          >
            <div className="flex items-center gap-3">
              <div className="relative z-20">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      aria-label={viewMode === "grid" ? "시간순 보기 전환" : "그리드 뷰 전환"}
                      className={cn(
                        "relative z-20 size-12 p-3 rounded-2xl shadow-sm border border-border",
                        viewMode === "grid"
                          ? "bg-card hover:bg-muted"
                          : "bg-indigo-50 border-indigo-200",
                      )}
                      onClick={handleToggleView}
                    >
                      {viewMode === "grid" ? (
                        <CalendarDays className="size-6 text-indigo-600" />
                      ) : (
                        <List className="size-6 text-indigo-600" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    <p>
                      {viewMode === "grid"
                        ? "시간순 보기 전환"
                        : "그리드 뷰 전환"}
                    </p>
                  </TooltipContent>
                </Tooltip>

              </div>
              <div className="flex flex-col">
                <h1 className="text-2xl font-bold text-foreground">
                  오늘의 {viewMode === "grid" ? "스케쥴" : "편성표"}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {format(currentDate, "yyyy년 M월 d일")}
                </p>
              </div>
            </div>
            <div
              className="flex flex-wrap items-center justify-center gap-2"
              data-snapshot-exclude="true"
            >
              {isLiveDebug && (
                <Button
                  variant="outline"
                  className="rounded-full h-9 px-3 text-xs sm:h-10 sm:px-4"
                  onClick={() => setShowLiveDebug((prev) => !prev)}
                  aria-pressed={showLiveDebug}
                >
                  라이브 진단 {showLiveDebug ? "숨김" : "보기"}
                </Button>
              )}
              <Tooltip delayDuration={0}>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="group inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-background/50 px-3 py-2 text-xs font-medium text-muted-foreground transition-all hover:bg-accent hover:text-accent-foreground sm:px-4 sm:h-10 h-9"
                    aria-label="라이브 표시 안내"
                    onClick={(e) => e.preventDefault()}
                  >
                    <Info className="h-3.5 w-3.5 transition-transform group-hover:scale-110" />
                    <span className="hidden sm:inline-block">
                      라이브 표시 기능 안내
                    </span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  className="max-w-[280px] text-center"
                >
                  <p>
                    같이보기 또는 해외 시청 불가능한 컨텐츠는
                    <br />
                    라이브 표시가 되지 않을 수 있습니다
                  </p>
                </TooltipContent>
              </Tooltip>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="default"
                    className="rounded-full h-9 px-3 shadow-md transition-all hover:shadow-lg sm:h-10 sm:px-4"
                    disabled={isSnapshotProcessing}
                    aria-label="스케쥴 복사 옵션"
                  >
                    {isSnapshotProcessing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span className="hidden sm:inline">
                      {isSnapshotProcessing
                        ? "이미지 생성 중..."
                        : "이미지 다운로드"}
                    </span>
                    <ChevronDown className="h-4 w-4 ml-1 opacity-70" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => void handleDownloadSnapshot()}
                    disabled={isSnapshotProcessing}
                    className="font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                  >
                    {isSnapshotProcessing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    이미지 다운로드 (Beta)
                    <span className="ml-2 text-[11px] text-white/90">추천</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => void handleCopySnapshot()}
                    disabled={isSnapshotProcessing}
                    className="text-muted-foreground cursor-pointer"
                  >
                    {isSnapshotProcessing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    클립보드 복사
                  </DropdownMenuItem>
                  {viewMode === "timeline" && <>
                    <div role="separator" className="bg-border -mx-1 my-1 h-px" />
                    <DropdownMenuItem onSelect={() => void handleDownloadSnapshot("legacy")} disabled={isSnapshotProcessing}>
                      <Download className="h-4 w-4" />기존 편성표 다운로드
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void handleCopySnapshot("legacy")} disabled={isSnapshotProcessing}>
                      <Copy className="h-4 w-4" />기존 편성표 복사
                    </DropdownMenuItem>
                  </>}
                </DropdownMenuContent>
              </DropdownMenu>
              <ScheduleAddMenu members={editorMembers.data ?? members} initialDate={currentDate} isAdmin={isAdmin} onManual={() => {
                setEditingSchedule(null); setInitialMemberUid(null); setIsEditDialogOpen(true);
              }}/>

              <DateNavigation previousLabel="이전 날짜로 이동" nextLabel="다음 날짜로 이동" todayLabel="오늘로 이동" compactTodayLabel="오늘"
                isCurrent={isSameDay(currentDate, new Date())} onPrevious={handlePrevDay} onNext={handleNextDay} onToday={handleToday} />
            </div>
          </div>

          {isLiveDebug && showLiveDebug && (
            <div className="rounded-2xl border border-amber-200/60 bg-amber-50/70 p-4 text-xs text-amber-950">
              <div className="flex flex-wrap items-center gap-3 font-semibold">
                <span>라이브 진단</span>
                {liveDebugUpdatedAt && (
                  <span className="text-amber-700">
                    업데이트: {new Date(liveDebugUpdatedAt).toLocaleString()}
                  </span>
                )}
                <span className="text-amber-700">
                  항목: {liveDebugRows.length}개
                </span>
              </div>
              {liveDebugRows.length === 0 ? (
                <p className="mt-2 text-amber-700">
                  조회 결과가 없습니다. 채널 ID 추출 여부를 확인하세요.
                </p>
              ) : (
                <div className="mt-3 grid gap-2">
                  {liveDebugRows.map((row) => (
                    <div
                      key={`${row.memberUid}-${row.channelId}`}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/60 bg-white/70 px-3 py-2"
                    >
                      <span className="font-semibold">{row.memberName}</span>
                      <span className="text-amber-700">({row.memberUid})</span>
                      <span className="text-amber-700">
                        채널: {row.channelId}
                      </span>
                      <span>상태: {row.status ?? "unknown"}</span>
                      <span>HTTP: {row.httpStatus ?? "n/a"}</span>
                      <span>
                        캐시:{" "}
                        {row.cacheHit === null
                          ? "n/a"
                          : row.cacheHit
                            ? "hit"
                            : "miss"}
                      </span>
                      <span>
                        경과:{" "}
                        {row.cacheAgeMs === null
                          ? "n/a"
                          : `${Math.floor(row.cacheAgeMs / 1000)}s`}
                      </span>
                      {row.staleCacheUsed && (
                        <span className="text-amber-700">stale-cache</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}


          {/* D-Day & Notice Row */}
          {hasDailyContextRow && (
            <div
              className="flex flex-col gap-3 sm:gap-4 lg:flex-row"
              data-daily-context-row="true"
            >
              {ddayForToday.length > 0 && (
                <div className="flex min-w-0 flex-col gap-2 w-full lg:w-auto lg:min-w-[300px] lg:max-w-[460px]">
                  <div
                    className="flex min-w-0 flex-col gap-2 w-full lg:flex-row lg:overflow-x-auto"
                    role="group"
                    aria-label="기념일"
                    tabIndex={0}
                  >
                    {ddayForToday.map((dday) => {
                      const palette =
                        (dday.colors?.length ? dday.colors : undefined) ||
                        (dday.color ? [dday.color] : []);
                      const primary = palette[0];
                      const contrastColor = primary
                        ? getContrastColor(primary)
                        : undefined;
                      const gradient =
                        palette.length > 1
                          ? `linear-gradient(90deg, ${palette.join(", ")})`
                          : primary;
                      const cardStyle =
                        dday.isToday && gradient
                          ? {
                              background: gradient,
                              color: contrastColor,
                            }
                          : !dday.isToday && primary
                            ? { color: primary }
                            : undefined;

                      return (
                        <div
                          key={dday.id}
                          className={cn(
                            "flex min-h-14 min-w-0 items-center gap-3 px-3 py-2 rounded-xl border shadow-md text-sm font-semibold lg:min-w-[180px] lg:flex-1",
                            dday.isToday
                              ? dday.colors?.length
                                ? "text-white"
                                : "bg-linear-to-r from-amber-400 via-pink-500 to-indigo-500 text-white"
                              : "bg-white text-foreground border-border dark:bg-card dark:border-border",
                          )}
                          style={cardStyle}
                        >
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center whitespace-nowrap px-2 py-1 rounded-full text-xs font-black",
                              dday.isToday
                                ? "bg-white/25"
                                : "bg-white/80 text-amber-900 dark:bg-black/30 dark:text-amber-50",
                            )}
                          >
                            {formatDDayLabel(dday.daysUntil)}
                          </span>
                          <div className="flex flex-col min-w-0">
                            <span className="truncate" title={`${dday.title}${dday.anniversaryLabel ? ` · ${dday.anniversaryLabel}` : ""}`}>
                              {dday.title}
                              {dday.anniversaryLabel
                                ? ` · ${dday.anniversaryLabel}`
                                : ""}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {visibleNotices.length > 0 && (
                <div
                  className="w-full min-w-0 flex-1 lg:self-start"
                  data-daily-notice-slot="true"
                >
                  <NoticeBanner notices={visibleNotices} />
                </div>
              )}
            </div>
          )}

          <ScheduleUpdatedAt
            updatedAt={board?.updatedAt}
            label="최종 편집"
            className="-mb-2 -mt-2 ml-auto px-1"
          />

          {/* Grid Section */}
          {viewMode === "grid" ? (
            <div
              aria-label="Daily Schedule Grid"
              className={cn("grid gap-4 sm:gap-6 w-full", site.id === "luvdia" ? "luvdia-daily-grid" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5")}
            >
              {!isDailyScheduleLoading && members.length > 0 ? (
                members.map((member) => {
                  const memberSchedules =
                    schedulesByMemberUid.get(member.uid) ?? [];

                  if (site.id === "luvdia") return (
                    <LuvDiaMemberCard
                      key={member.uid}
                      member={member}
                      schedules={memberSchedules}
                      isToday={isToday}
                      liveStatus={isToday && !liveStatusQuery.isError ? liveStatuses[member.uid] : undefined}
                      isLiveStatusPending={liveStatusEnabled && liveStatusQuery.isPending}
                      onScheduleClick={handleScheduleClick}
                      onAddSchedule={memberUid => {
                        setEditingSchedule(null);
                        setInitialMemberUid(memberUid);
                        setIsEditDialogOpen(true);
                      }}
                    />
                  );

                  return (
                    <div key={member.uid} className="h-full">
                      <div className="sm:hidden h-full">
                        <CardMemberCompact
                          member={member}
                          schedules={memberSchedules}
                          liveStatus={isToday ? liveStatuses[member.uid] : undefined}
                          onScheduleClick={handleScheduleClick}
                          onAddSchedule={(memberUid) => {
                            setEditingSchedule(null);
                            setInitialMemberUid(memberUid);
                            setIsEditDialogOpen(true);
                          }}
                        />
                      </div>
                      <div className="hidden sm:block h-full">
                        <CardMember
                          member={member}
                          schedules={memberSchedules}
                          liveStatus={isToday ? liveStatuses[member.uid] : undefined}
                          onScheduleClick={handleScheduleClick}
                          onAddSchedule={(memberUid) => {
                            setEditingSchedule(null);
                            setInitialMemberUid(memberUid);
                            setIsEditDialogOpen(true);
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <>
                  {Array.from({ length: site.id === "luvdia" ? 2 : 5 }).map((_, i) => (
                    site.id === "luvdia" ? <LuvDiaMemberCardSkeleton key={i} /> : <CardMemberSkeleton key={i} />
                  ))}
                </>
              )}
            </div>
          ) : (
            <ChronologicalScheduleList
              members={members}
              schedules={schedules}
              loading={isDailyScheduleLoading}
              liveStatuses={isToday ? liveStatuses : {}}
              onScheduleClick={handleScheduleClick}
            />
          )}
        </div>
      </div>

      </div>

      <RecoveryPet siteId={site.id} isAdmin={isAdmin} />

      {/* Edit Dialog */}
      <ScheduleDialog
        inputMode={inputModePreference?.mode}
        inputModeLoading={inputModePreference?.reading}
        isAdmin={isAdmin}
        open={isEditDialogOpen}
        onOpenChange={(open) => {
          setIsEditDialogOpen(open);
          if (!open) {
            setEditingSchedule(null);
            setInitialMemberUid(null);
          }
        }}
        onSubmit={handleSaveSchedule}
        onDelete={handleDeleteSchedule}
        members={editorMembers.data ?? members}
        initialDate={currentDate}
        initialMemberUid={initialMemberUid ?? undefined}
        schedule={editingSchedule}
      />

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
    </div>
  );
};
import { useSiteContentDate } from "@/features/site-content";
import { site } from "@/shared/config/site";
