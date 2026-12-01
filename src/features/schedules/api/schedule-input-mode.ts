import { apiRoutes } from "@contracts/api-routes";
import {
  isScheduleInputMode,
  type ScheduleInputMode,
  type ScheduleInputModeResponse,
} from "@contracts/schedule-input-mode";
import { ApiError, apiFetch } from "@/shared/api/client";

export async function requestScheduleInputMode(
  getToken: () => Promise<string | null>,
  options: { signal?: AbortSignal; mode?: ScheduleInputMode } = {},
): Promise<ScheduleInputMode> {
  const token = await getToken();
  options.signal?.throwIfAborted();
  if (!token) throw new ApiError("Authentication required", 401);

  const response = await apiFetch<ScheduleInputModeResponse>(
    apiRoutes.schedules.inputMode.build(),
    {
      auth: "required",
      headers: { Authorization: `Bearer ${token}` },
      credentials: "omit",
      cache: "no-store",
      signal: options.signal,
      ...(options.mode === undefined ? {} : { method: "PUT", json: { mode: options.mode } }),
    },
  );
  if (!isScheduleInputMode(response?.mode)) throw new Error("Invalid schedule input mode");
  return response.mode;
}
