// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScheduleSaveFeedback } from "./use-schedule-save-feedback";

const saveMock = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({
  session: null as { id: string; user: { id: string }; getToken: () => Promise<string | null> } | null,
}));
vi.mock("@clerk/clerk-react", () => ({ useSession: () => ({ isLoaded: true, session: auth.session }) }));
vi.mock("@/features/schedules", () => ({ saveScheduleWithConflicts: saveMock }));

const input = {
  member_uid: 1, date: new Date(2026, 8, 15), title: "새 방송",
  status: "방송" as const, start_time: "19:30",
};

function setup() {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries").mockResolvedValue();
  const hook = renderHook(() => useScheduleSaveFeedback(), {
    wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children),
  });
  return { ...hook, invalidate };
}

describe("schedule save feedback", () => {
  afterEach(() => { cleanup(); vi.resetAllMocks(); auth.session = null; });

  it("서버 저장 결과와 입력 날짜를 성공 안내에 보존한다", async () => {
    saveMock.mockResolvedValue({ success: true, scheduleId: 42, deletedIds: [3, 4] });
    const { result } = setup();
    await act(() => result.current.save(input));
    expect(result.current.feedback).toEqual({ ...input, scheduleId: 42, deletedCount: 2, refresh: "ready" });
  });

  it("저장 실패를 입력 폼에 전달하며 성공 안내를 만들지 않는다", async () => {
    const error = new Error("write failed");
    saveMock.mockRejectedValue(error);
    const { result, invalidate } = setup();
    await act(async () => { await expect(result.current.save(input)).rejects.toThrow(error); });
    expect(result.current.feedback).toBeNull();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("불확정 저장 재시도는 같은 키를 유지하고 새 내용 또는 성공 이후에는 새 키를 사용한다",async()=>{
    saveMock.mockRejectedValueOnce(new Error("Response lost")).mockResolvedValue({success:true,scheduleId:42,deletedIds:[]});
    const {result}=setup();
    await act(async()=>{await expect(result.current.save(input)).rejects.toThrow("Response lost");});
    const originalKey=saveMock.mock.calls[0][1];
    expect(originalKey).toMatch(/^[a-f0-9-]{36}$/);
    await act(()=>result.current.save(input));
    expect(saveMock.mock.calls[1][1]).toBe(originalKey);
    await act(()=>result.current.save(input));
    expect(saveMock.mock.calls[2][1]).not.toBe(originalKey);
    saveMock.mockRejectedValueOnce(new Error("Response lost again"));
    await act(async()=>{await expect(result.current.save(input)).rejects.toThrow("Response lost again");});
    const uncertainKey=saveMock.mock.calls[3][1];
    await act(()=>result.current.save({...input,title:"새 논리 저장"}));
    expect(saveMock.mock.calls[4][1]).not.toBe(uncertainKey);
  });

  it("목록 갱신 실패를 저장 성공과 구분하고 읽기만 재시도한다", async () => {
    saveMock.mockResolvedValue({ success: true, scheduleId: 42, deletedIds: [] });
    const { result, invalidate } = setup();
    invalidate.mockRejectedValueOnce(new Error("read failed"));
    await act(() => result.current.save(input));
    expect(result.current.feedback?.refresh).toBe("failed");
    await act(() => result.current.retryRefresh());
    await waitFor(() => expect(result.current.feedback?.refresh).toBe("ready"));
    expect(invalidate).toHaveBeenCalledTimes(2);
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it("인증을 잃어도 불확정 저장을 비로그인 요청으로 보내지 않는다", async () => {
    const getToken = vi.fn().mockResolvedValueOnce("first-token").mockResolvedValueOnce(null).mockResolvedValueOnce("renewed-token");
    auth.session = { id: "first-session", user: { id: "original-user" }, getToken };
    saveMock.mockRejectedValueOnce(new Error("Response lost")).mockResolvedValueOnce({ success: true, scheduleId: 42, deletedIds: [] });
    const { result, rerender } = setup();
    await act(async () => { await expect(result.current.save(input)).rejects.toThrow("Response lost"); });
    await act(async () => { await expect(result.current.save(input)).rejects.toMatchObject({ status: 401 }); });
    auth.session = null;
    rerender();
    await act(async () => { await expect(result.current.save(input)).rejects.toMatchObject({ status: 401 }); });
    auth.session = { id: "different-session", user: { id: "different-user" }, getToken };
    rerender();
    await act(async () => { await expect(result.current.save(input)).rejects.toMatchObject({ status: 401 }); });
    expect(saveMock).toHaveBeenCalledTimes(1);
    auth.session = { id: "renewed-session", user: { id: "original-user" }, getToken };
    rerender();
    await act(() => result.current.save(input));
    expect(saveMock.mock.calls[1]).toEqual([input, saveMock.mock.calls[0][1], "renewed-token"]);
  });

  it("이전 저장의 늦은 조회 실패가 같은 일정의 최신 성공 안내를 덮지 않는다", async () => {
    saveMock.mockResolvedValue({ success: true, scheduleId: 42, deletedIds: [] });
    const { result, invalidate } = setup();
    let rejectOldRead!: (reason: Error) => void;
    invalidate.mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectOldRead = reject; }));
    await act(() => result.current.save(input));
    await act(() => result.current.save({ ...input, title: "최신 수정" }));
    await act(async () => { rejectOldRead(new Error("old read failed")); });
    expect(result.current.feedback?.title).toBe("최신 수정");
    expect(result.current.feedback?.refresh).toBe("ready");
  });
});
