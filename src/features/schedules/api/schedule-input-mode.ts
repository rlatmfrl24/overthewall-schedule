import { apiRoutes } from "@contracts/api-routes";
import {
  isScheduleInputMode,
  type ScheduleInputMode,
  type ScheduleInputModeResponse,
} from "@contracts/schedule-input-mode";
import { ApiError, apiFetch } from "@/shared/api/client";

export const SCHEDULE_INPUT_MODE_TIMEOUT_MS = 5_000;

export async function requestScheduleInputMode(
  getToken: () => Promise<string | null>,
  options: { signal?: AbortSignal; mode?: ScheduleInputMode } = {},
): Promise<ScheduleInputMode> {
  options.signal?.throwIfAborted();
  const controller = new AbortController();
  const { signal } = controller;
  const abortFromCaller = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Schedule input mode request timed out", "TimeoutError"));
  }, SCHEDULE_INPUT_MODE_TIMEOUT_MS);
  const aborted = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  const readOrSave = async () => {
    const token = await getToken();
    signal.throwIfAborted();
    if (!token) throw new ApiError("Authentication required", 401);
    const response = await apiFetch<ScheduleInputModeResponse>(
      apiRoutes.schedules.inputMode.build(),
      {
        auth: "required",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "omit",
        cache: "no-store",
        signal,
        ...(options.mode === undefined ? {} : { method: "PUT", json: { mode: options.mode } }),
      },
    );
    if (!isScheduleInputMode(response?.mode)) throw new Error("Invalid schedule input mode");
    return response.mode;
  };
  try {
    return await Promise.race([readOrSave(), aborted]);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abortFromCaller);
  }
}
