import { useSession } from "@clerk/clerk-react";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DEFAULT_SCHEDULE_INPUT_MODE, isScheduleInputMode, type ScheduleInputMode } from "@contracts/schedule-input-mode";
import { site } from "@/shared/config/site";
import { requestScheduleInputMode } from "../api/schedule-input-mode";
import { ScheduleInputModeContextProvider } from "./schedule-input-mode-context";

const guestStorageKey = `${site.id}-schedule-input-mode`;
const accountKey = (sessionId: string | undefined) =>
  ["schedule-input-mode", site.id, sessionId] as const;

function readGuestMode() {
  try {
    const mode = localStorage.getItem(guestStorageKey);
    return isScheduleInputMode(mode) ? mode : DEFAULT_SCHEDULE_INPUT_MODE;
  } catch {
    return DEFAULT_SCHEDULE_INPUT_MODE;
  }
}

export function ScheduleInputModeProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const sessionId = session?.id;
  const [guestMode, setGuestMode] = useState(readGuestMode);
  useEffect(() => {
    const syncGuestMode = (event: StorageEvent) => {
      if ((event.key === guestStorageKey || event.key === null) && event.storageArea === window.localStorage) {
        setGuestMode(readGuestMode());
      }
    };
    window.addEventListener("storage", syncGuestMode);
    return () => window.removeEventListener("storage", syncGuestMode);
  }, []);
  const client = useQueryClient();
  const pendingWrite = useRef<{ sessionId: string; result: Promise<ScheduleInputMode> } | null>(null);
  const account = useQuery({
    queryKey: accountKey(sessionId),
    queryFn: session ? ({ signal }) => requestScheduleInputMode(() => session.getToken(), { signal }) : skipToken,
    retry: false,
    networkMode: "always",
    refetchOnWindowFocus: "always",
  });
  const refetchAccount = account.refetch;
  const save = useMutation({
    mutationFn: async (request: {
      sessionId: string;
      getToken: () => Promise<string | null>;
      mode: ScheduleInputMode;
    }) => {
      await client.cancelQueries({ queryKey: accountKey(request.sessionId) });
      return requestScheduleInputMode(request.getToken, { mode: request.mode });
    },
    onSuccess: async (mode, request) => {
      const key = accountKey(request.sessionId);
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, mode);
    },
    retry: false,
    networkMode: "always",
  });
  const activeSave = Boolean(session && save.variables?.sessionId === session.id);
  const saving = activeSave && save.isPending;
  const failedMode = activeSave && save.isError ? save.variables?.mode : undefined;

  const resolveAccountMode = useCallback(async () => {
    const write = pendingWrite.current;
    if (write && write.sessionId === sessionId) await write.result.catch(() => undefined);
    await client.cancelQueries({ queryKey: accountKey(sessionId) });
    const result = await refetchAccount();
    return result.isSuccess ? result.data : DEFAULT_SCHEDULE_INPUT_MODE;
  }, [client, refetchAccount, sessionId]);

  function selectMode(mode: ScheduleInputMode) {
    if (!session) {
      setGuestMode(mode);
      try {
        localStorage.setItem(guestStorageKey, mode);
      } catch {
        // Remain usable for the current visit when browser storage is unavailable.
      }
      return;
    }
    if (pendingWrite.current?.sessionId === session.id) return;
    const result = save.mutateAsync({ sessionId: session.id, getToken: () => session.getToken(), mode });
    pendingWrite.current = { sessionId: session.id, result };
    void result.catch(() => undefined).finally(() => {
      if (pendingWrite.current?.result === result) pendingWrite.current = null;
    });
  }

  return (
    <ScheduleInputModeContextProvider value={{
      mode: session ? (account.isError ? DEFAULT_SCHEDULE_INPUT_MODE : account.data ?? DEFAULT_SCHEDULE_INPUT_MODE) : guestMode,
      reading: Boolean(session && account.isPending),
      readFailed: Boolean(session && account.isError),
      saving,
      failedMode,
      selectMode,
      reload: () => { if (session) void account.refetch(); },
      resolveAccountMode: session ? resolveAccountMode : undefined,
    }}>
      {children}
    </ScheduleInputModeContextProvider>
  );
}
