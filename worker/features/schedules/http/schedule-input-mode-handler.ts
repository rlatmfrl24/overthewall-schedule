import {
  DEFAULT_SCHEDULE_INPUT_MODE,
  isScheduleInputMode,
  type ScheduleInputMode,
  type ScheduleInputModeResponse,
} from "@contracts/schedule-input-mode";
import { authenticateRequest } from "../../../platform/auth";
import type { Env } from "../../../platform/types";
import type { ScheduleInputModeRepository } from "../application/ports/schedule-input-mode-repository";

const headers = { "Cache-Control": "no-store", Vary: "Authorization, Cookie" };

async function readMode(request: Request): Promise<ScheduleInputMode | null> {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Object.keys(body).length !== 1 || !("mode" in body)) {
    return null;
  }
  return isScheduleInputMode(body.mode) ? body.mode : null;
}

function modeResponse(mode: ScheduleInputMode) {
  const body: ScheduleInputModeResponse = { mode };
  return Response.json(body, { headers });
}

export const createScheduleInputModeHandler =
  (resolveRepository: (env: Env) => ScheduleInputModeRepository) =>
  async (request: Request, env: Env): Promise<Response> => {
    try {
      const auth = await authenticateRequest(request, env);
      if (!auth.ok) {
        return new Response(auth.response.body, { status: auth.response.status, headers });
      }
      if (new URL(request.url).searchParams.size) {
        return new Response("Invalid query parameters", { status: 400, headers });
      }

      const userId = auth.user.id;
      if (request.method === "GET") {
        const mode = await resolveRepository(env).read(userId);
        return modeResponse(mode ?? DEFAULT_SCHEDULE_INPUT_MODE);
      }
      if (request.method !== "PUT") {
        return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "GET, PUT" } });
      }

      const mode = await readMode(request);
      if (!mode) return new Response("Invalid schedule input mode", { status: 400, headers });
      return modeResponse(await resolveRepository(env).save(userId, mode));
    } catch (error) {
      console.error("[schedules.input-mode] request failed", error);
      return new Response("Schedule input mode unavailable", { status: 503, headers });
    }
  };
