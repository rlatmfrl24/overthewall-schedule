// @vitest-environment jsdom
import React, { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ScheduleInputMode } from "@contracts/schedule-input-mode";
import { createMemberFixture } from "@/test/member-fixtures";
import { SCHEDULE_INPUT_MODE_TIMEOUT_MS } from "../api/schedule-input-mode";
import { ScheduleDialog } from "../ui/schedule-dialog";
import { useScheduleInputModePreference } from "./schedule-input-mode-context";
import { ScheduleInputModeProvider } from "./schedule-input-mode-provider";

const TestSession = React.createContext<string | null>("a");
vi.mock("@clerk/clerk-react", () => ({
  useSession() {
    const id = React.useContext(TestSession);
    return { session: id ? { id, getToken: async () => "token-" + id } : null };
  },
}));

const members = [createMemberFixture()];
const clients: QueryClient[] = [];

function TestBoard() {
  const preference = useScheduleInputModePreference()!;
  const [open, setOpen] = useState(false);
  return <>
    <button onClick={() => setOpen(true)}>열기</button>
    <button onClick={() => preference.selectMode("stepper")}>모드 변경</button>
    <ScheduleDialog open={open} onOpenChange={setOpen} onSubmit={vi.fn()} members={members}
      inputMode={preference.mode} resolveInputMode={preference.resolveAccountMode} />
  </>;
}

function mountClient(sessionId: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
  clients.push(client);
  const tree = (id: string | null) => <QueryClientProvider client={client}>
    <TestSession.Provider value={id}><ScheduleInputModeProvider><TestBoard /></ScheduleInputModeProvider></TestSession.Provider>
  </QueryClientProvider>;
  const view = render(tree(sessionId));
  const mode = () => client.getQueryData(["schedule-input-mode", "otw", sessionId]);
  return { controls: within(view.container), mode, switchSession: (id: string | null) => view.rerender(tree(id)) };
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() { /* Layout is measured in browser tests. */ }
    unobserve() { /* Resize notifications are unused here. */ }
    disconnect() { /* Resize notifications are unused here. */ }
  });
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach(client => client.clear());
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("다른 탭의 비로그인 설정은 다음 초안부터 적용한다", async () => {
  const guest = mountClient(null);
  fireEvent.click(guest.controls.getByRole("button", { name: "열기" }));
  const key = "otw-schedule-input-mode";
  act(() => {
    localStorage.setItem(key, "stepper");
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: "stepper", storageArea: localStorage }));
  });
  expect(screen.getByRole("group", { name: "일정 정보 입력" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  fireEvent.click(await guest.controls.findByRole("button", { name: "열기" }));
  expect(await screen.findByRole("navigation", { name: "스케쥴 추가 단계" })).toBeTruthy();
});

it("같은 계정의 다른 세션이 보이는 채로 있어도 다음 진입에서 최신 모드를 적용한다", async () => {
  let saved: ScheduleInputMode = "single";
  const fetch = vi.fn(async (_: string, init: RequestInit) => {
    if (init.method === "PUT") saved = JSON.parse(init.body as string).mode;
    return Response.json({ mode: saved });
  });
  vi.stubGlobal("fetch", fetch);
  const first = mountClient("a");
  const second = mountClient("b");
  await waitFor(() => expect(second.mode()).toBe("single"));
  fireEvent.click(first.controls.getByRole("button", { name: "모드 변경" }));
  await waitFor(() => expect(first.mode()).toBe("stepper"));
  expect(second.mode()).toBe("single");
  fireEvent.click(second.controls.getByRole("button", { name: "열기" }));
  expect(await screen.findByRole("navigation", { name: "스케쥴 추가 단계" })).toBeTruthy();
  expect(second.mode()).toBe("stepper");
});

it("다른 계정으로 전환한 뒤에는 이전 계정의 늦은 응답이 섞이지 않고 로그아웃하면 비로그인 설정을 되찾는다", async () => {
  localStorage.setItem("otw-schedule-input-mode", "stepper");
  let respondForPreviousAccount!: (response: Response) => void;
  const previousAccount = new Promise<Response>(resolve => { respondForPreviousAccount = resolve; });
  const fetch = vi.fn((_url: string, init: RequestInit) =>
    new Headers(init.headers).get("Authorization") === "Bearer token-a"
      ? previousAccount
      : Promise.resolve(Response.json({ mode: "single" })));
  vi.stubGlobal("fetch", fetch);
  const current = mountClient("a");
  fireEvent.click(current.controls.getByRole("button", { name: "열기" }));
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.getByText("일정 추가 방식을 불러오는 중…")).toBeTruthy();

  current.switchSession("b");
  expect(await screen.findByRole("group", { name: "일정 정보 입력" })).toBeTruthy();
  await act(async () => {
    respondForPreviousAccount(Response.json({ mode: "stepper" }));
    await previousAccount;
  });
  expect(screen.queryByRole("navigation", { name: "스케쥴 추가 단계" })).toBeNull();

  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "취소" }));
  const opener = await current.controls.findByRole("button", { name: "열기" });
  current.switchSession(null);
  fireEvent.click(opener);
  expect(await screen.findByRole("navigation", { name: "스케쥴 추가 단계" })).toBeTruthy();
});

it("설정 조회에 응답이 없어도 제한 시간 후 한 화면 입력으로 전환한다", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn<typeof globalThis.fetch>(() => new Promise<Response>(() => {}));
  vi.stubGlobal("fetch", fetch);
  const current = mountClient("a");
  fireEvent.click(current.controls.getByRole("button", { name: "열기" }));
  expect(screen.getByText("일정 추가 방식을 불러오는 중…")).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(SCHEDULE_INPUT_MODE_TIMEOUT_MS + 50); });
  expect(screen.getByRole("group", { name: "일정 정보 입력" })).toBeTruthy();
  expect(fetch.mock.calls.at(-1)?.[1]?.signal?.aborted).toBe(true);
});
