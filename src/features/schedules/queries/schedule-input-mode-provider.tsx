import { useSession } from "@clerk/clerk-react";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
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
  const [guestMode, setGuestMode] = useState(readGuestMode);
  const client = useQueryClient();
  const account = useQuery({
    queryKey: accountKey(session?.id),
    queryFn: session ? ({ signal }) => requestScheduleInputMode(() => session.getToken(), { signal }) : skipToken,
    retry: false,
    networkMode: "always",
    refetchOnWindowFocus: "always",
  });
  const save = useMutation({
    mutationFn: async (request: {
      sessionId: string;
      getToken: () => Promise<string | null>;
      mode: ScheduleInputMode;
    }) => {
      await client.cancelQueries({ queryKey: accountKey(request.sessionId) });
      return requestScheduleInputMode(request.getToken, { mode: request.mode });
    },
    retry: false,
    networkMode: "always",
  });
  const activeSave = Boolean(session && save.variables?.sessionId === session.id);
  const saving = activeSave && save.isPending;
  const failedMode = activeSave && save.isError ? save.variables?.mode : undefined;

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
    if (saving) return;
    const key = accountKey(session.id);
    save.mutate(
      { sessionId: session.id, getToken: () => session.getToken(), mode },
      {
        onSuccess: (savedMode) => {
          void client.cancelQueries({ queryKey: key });
          client.setQueryData(key, savedMode);
        },
      },
    );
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
    }}>
      {children}
    </ScheduleInputModeContextProvider>
  );
}
