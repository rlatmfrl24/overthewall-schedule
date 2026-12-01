import { applyD1Migrations, env, type D1Migration } from "cloudflare:test";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { apiRoutes } from "@contracts/api-routes";
import { handleWorkerFetch } from "./fetch";
import { clearAuthCachesForTests } from "../platform/auth";
import type { Env } from "../platform/types";
import { siteEnv } from "../test-support/site-env";

const bindings = env as unknown as Env & {
  SCHEDULE_INPUT_MODE_MIGRATIONS: D1Migration[];
  transition_target_db: D1Database;
};
const path = apiRoutes.schedules.inputMode.pattern;
const origin = "http://localhost:5173";
const issuer = "https://schedule-input-mode.clerk.invalid";
const algorithm = "RSASSA-PKCS1-v1_5";
let keys: CryptoKeyPair;

const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const part = (value: unknown) => encode(new TextEncoder().encode(JSON.stringify(value)));

async function request(
  userId?: string,
  init: RequestInit = {},
  site: "otw" | "luvdia" = "otw",
  sessionId = "original-session",
  tokenIssuer = issuer,
) {
  const headers = new Headers(init.headers);
  if (userId) {
    const header = part({ alg: "RS256", kid: "schedule-input-mode-key" });
    const payload = part({ iss: tokenIssuer, azp: origin, sub: userId, sid: sessionId, exp: Math.floor(Date.now() / 1000) + 3600 });
    const input = `${header}.${payload}`;
    const signature = await crypto.subtle.sign(algorithm, keys.privateKey, new TextEncoder().encode(input));
    headers.set("Authorization", `Bearer ${input}.${encode(new Uint8Array(signature))}`);
  }
  return handleWorkerFetch(new Request(`${origin}${path}`, { ...init, headers }), {
    ...bindings,
    ...siteEnv(site),
    otw_db: site === "otw" ? bindings.otw_db : bindings.transition_target_db,
    CLERK_ISSUER: issuer,
    CLERK_JWKS_URL: `${issuer}/.well-known/jwks.json`,
    CLERK_AUTHORIZED_PARTIES: origin,
  } as Env);
}

beforeAll(async () => {
  expect(bindings.SCHEDULE_INPUT_MODE_MIGRATIONS).toHaveLength(1);
  await Promise.all([bindings.otw_db, bindings.transition_target_db].map(
    db => applyD1Migrations(db, bindings.SCHEDULE_INPUT_MODE_MIGRATIONS),
  ));
  const keyPair = await crypto.subtle.generateKey(
    { name: algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  if (!("publicKey" in keyPair)) throw new Error("Expected an RSA key pair");
  keys = keyPair;
  const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    if (String(input) !== `${issuer}/.well-known/jwks.json`) throw new Error(`Unexpected fetch: ${input}`);
    return Response.json({ keys: [{ ...jwk, kid: "schedule-input-mode-key", alg: "RS256", use: "sig" }] });
  });
});

afterAll(() => {
  clearAuthCachesForTests();
  vi.unstubAllGlobals();
});

it("uses the authenticated account across sessions and an isolated site database", async () => {
  const read = await request("alice");
  expect(read.status).toBe(200);
  expect(read.headers.get("Cache-Control")).toBe("no-store");
  expect(read.headers.get("Vary")).toBe("Authorization, Cookie");
  expect(await read.json()).toEqual({ mode: "single" });
  expect(await bindings.otw_db.prepare("SELECT COUNT(*) AS count FROM schedule_input_modes").first("count")).toBe(0);

  const put = (mode: string) => request("alice", { method: "PUT", body: JSON.stringify({ mode }) });
  const saved = await put("stepper");
  expect(saved.status).toBe(200);
  expect(await saved.json()).toEqual({ mode: "stepper" });
  expect(await (await request("alice", {}, "otw", "second-device-session")).json()).toEqual({ mode: "stepper" });
  expect(await (await request("bob")).json()).toEqual({ mode: "single" });
  expect(await (await request("alice", {}, "luvdia")).json()).toEqual({ mode: "single" });

  const writes = await Promise.all([put("stepper"), put("single"), put("single")]);
  expect(await Promise.all(writes.map(response => response.json()))).toEqual(
    [{ mode: "stepper" }, { mode: "single" }, { mode: "single" }],
  );
  const rows = await bindings.otw_db.prepare("SELECT user_id, mode FROM schedule_input_modes").all<{ user_id: string; mode: string }>();
  expect(rows.results).toHaveLength(1);
  expect(rows.results[0].user_id).toBe("alice");
  expect(await (await request("alice")).json()).toEqual({ mode: rows.results[0].mode });

  const savedInLuvDia = await request("alice", { method: "PUT", body: '{"mode":"stepper"}' }, "luvdia");
  expect(savedInLuvDia.status).toBe(200);
  expect(await (await request("alice", {}, "luvdia", "second-device-session")).json()).toEqual({ mode: "stepper" });
  expect(await (await request("alice")).json()).toEqual({ mode: rows.results[0].mode });
});

it("rejects unauthenticated access, a foreign issuer, and invalid PUT payloads", async () => {
  expect((await request()).status).toBe(401);
  expect((await request(undefined, { method: "PUT", body: '{"mode":"stepper"}' })).status).toBe(401);
  expect((await request("bob", {}, "otw", "session", "https://foreign.clerk.invalid")).status).toBe(401);
  for (const body of ["", "{", "null", '["stepper"]', '{"mode":"other"}', '{"mode":"stepper","userId":"alice"}']) {
    const response = await request("bob", { method: "PUT", body });
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  }
  expect(await (await request("bob")).json()).toEqual({ mode: "single" });
});
