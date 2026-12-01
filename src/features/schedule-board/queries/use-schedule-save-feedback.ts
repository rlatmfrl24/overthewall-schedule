import { useSession } from "@clerk/clerk-react";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { saveScheduleWithConflicts } from "@/features/schedules";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/query/query-keys";

type SaveInput = Parameters<typeof saveScheduleWithConflicts>[0];
export type ScheduleSaveFeedback = SaveInput & {
  scheduleId: number | null;
  deletedCount: number;
  refresh: "pending" | "ready" | "failed";
};

export function useScheduleSaveFeedback() {
  const { session, isLoaded } = useSession();
  const queryClient = useQueryClient();
  const latestSave = useRef<ScheduleSaveFeedback | null>(null);
  const request = useRef<{ body: string; id: string; sessionId: string | null } | null>(null);
  const [feedback, setFeedback] = useState<ScheduleSaveFeedback | null>(null);

  const refreshSchedules = async (saved: ScheduleSaveFeedback) => {
    const update = (refresh: ScheduleSaveFeedback["refresh"]) => {
      setFeedback((current) => current && latestSave.current === saved
        ? { ...current, refresh } : current);
    };
    update("pending");
    try {
      await queryClient.invalidateQueries(
        { queryKey: queryKeys.schedules.all },
        { throwOnError: true },
      );
      update("ready");
    } catch {
      // The write already succeeded. Retrying this action must only read.
      update("failed");
    }
  };

  const save = async (data: SaveInput) => {
    const body = JSON.stringify(data);
    const sessionId = session?.id ?? null;
    if (!isLoaded || (request.current?.body === body && request.current.sessionId !== sessionId)) {
      throw new ApiError("이전 저장과 동일한 로그인 상태에서 다시 확인해주세요.", 401);
    }
    const token = session ? await session.getToken() : null;
    if (session && !token) throw new ApiError("로그인 상태를 확인한 뒤 다시 저장해주세요.", 401);
    if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID(), sessionId };
    const result = await saveScheduleWithConflicts(data, request.current.id, token);
    if (!result.success || (result.action !== "delete_conflicts" && !Number.isSafeInteger(result.scheduleId))) {
      throw new Error("일정 저장 결과를 확인하지 못했습니다.");
    }
    request.current=null;
    const saved: ScheduleSaveFeedback = {
      ...data,
      scheduleId: result.scheduleId,
      deletedCount: result.deletedIds.length,
      refresh: "pending",
    };
    latestSave.current = saved;
    setFeedback(saved);
    void refreshSchedules(saved);
    return result;
  };

  return {
    save,
    feedback,
    dismiss: () => { latestSave.current = null; setFeedback(null); },
    retryRefresh: () => { if (latestSave.current) void refreshSchedules(latestSave.current); },
  };
}
