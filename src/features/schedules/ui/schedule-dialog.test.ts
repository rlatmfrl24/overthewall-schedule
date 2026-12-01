import { createMemberFixture } from "@/test/member-fixtures";
// @vitest-environment jsdom
import { UnsavedChangesContext } from "@/shared/lib/unsaved-changes";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Member } from "@/features/members";
import type { SaveScheduleResult, ScheduleItem } from "../model/schedule";
import { ScheduleDialog } from "./schedule-dialog";
import {ApiError} from "@/shared/api/client";
import { SCHEDULE_SAVE_CONFLICT } from "@contracts/schedules";

const fetchSchedulesMock = vi.hoisted(() => vi.fn());
vi.mock("../api/schedules", () => ({ fetchSchedulesByDate: fetchSchedulesMock }));
vi.mock("@/shared/config/site", () => ({ site: { id: "luvdia" } }));

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

const member: Member = createMemberFixture({
    uid: 1,
    code: "m1",
    name: "테스트 멤버",
    main_color: "#336699",
    sub_color: "#99bbdd",
    oshi_mark: "🌙"
  });

const schedule: ScheduleItem = {
  id: 10,
  member_uid: member.uid,
  date: "2026-06-23",
  start_time: "22:00",
  title: "테스트 방송",
  status: "방송",
  created_at: "2026-06-20T00:00:00.000Z",
};

const renderDialog = (
  options: {
    schedule?: ScheduleItem | null;
    onDelete?: (id: number) => void | Promise<void>;
    onSubmit?: () => Promise<SaveScheduleResult>;
    startStep?: 1 | 2 | 3;
  } = {},
) => {
  const onSubmit = vi.fn(options.onSubmit ?? (async (): Promise<SaveScheduleResult> => ({
    success: true, action: options.schedule ? "update" : "create", scheduleId: options.schedule?.id ?? 42, deletedIds: [],
  })));
  const onDelete = options.onDelete ?? vi.fn();
  const onOpenChange = vi.fn();

  render(
    React.createElement(ScheduleDialog, {
      open: true,
      inputMode: "stepper",
      onOpenChange,
      onSubmit,
      members: [member],
      initialDate: new Date("2026-06-23T00:00:00+09:00"),
      initialMemberUid: member.uid,
      schedule: options.schedule ?? null,
      onDelete,
    }),
  );

  if (!options.schedule && options.startStep !== 1) {
    fireEvent.click(screen.getByRole("button", { name: "일정 내용 입력" }));
    if(options.startStep===3)fireEvent.click(screen.getByRole("button",{name:"방송 시간 입력"}));
  }
  return { onSubmit, onDelete, onOpenChange };
};

const saveNewSchedule = async () => {
  const timeStep=screen.queryByRole("button",{name:"방송 시간 입력"});
  if(timeStep)fireEvent.click(timeStep);
  const review=screen.queryByRole("button",{name:"저장 내용 확인"});
  if(review)fireEvent.click(review);
  fireEvent.click(await screen.findByRole("button",{name:"스케쥴 추가"}));
};

describe("ScheduleDialog", () => {
  it("닫는 동안 편집 화면을 유지하고 다음 진입에서만 추가/편집 모드를 전환한다", () => {
    const exitStyle = document.createElement("style");
    exitStyle.textContent = '[data-slot="dialog-content"][data-state="open"] { animation-name: dialog-enter; } [data-slot="dialog-content"][data-state="closed"] { animation-name: dialog-exit; }';
    document.head.append(exitStyle);
    const props = { onSubmit: vi.fn(), members: [member], onOpenChange: vi.fn() };
    const view = render(React.createElement(ScheduleDialog, { ...props, open: true, schedule }));
    try {
      view.rerender(React.createElement(ScheduleDialog, { ...props, open: false, schedule: null }));
      const closing = document.querySelector('[data-slot="dialog-content"][data-state="closed"]');
      expect(closing).toBeTruthy();
      expect(within(closing as HTMLElement).getByRole("heading", { name: "스케쥴 수정", hidden: true })).toBeTruthy();
      expect(within(closing as HTMLElement).getByDisplayValue(schedule.title!)).toBeTruthy();
      expect(within(closing as HTMLElement).queryByRole("navigation", { name: "스케쥴 추가 단계", hidden: true })).toBeNull();
      view.rerender(React.createElement(ScheduleDialog, { ...props, open: true, schedule: null }));
      expect(screen.getByRole("heading", { name: "스케쥴 추가" })).toBeTruthy();
      view.rerender(React.createElement(ScheduleDialog, { ...props, open: true, schedule: { ...schedule, title: "다른 일정" } }));
      expect(screen.getByRole("heading", { name: "스케쥴 수정" })).toBeTruthy();
      expect(screen.getByDisplayValue("다른 일정")).toBeTruthy();
    } finally {
      cleanup();
      exitStyle.remove();
    }
  });

  it("직접 추가를 네 화면으로 나누고 최종 확인 전에는 조회하거나 저장하지 않는다", async () => {
    const {onSubmit}=renderDialog({startStep:1});
    expect(screen.getByRole("navigation",{name:"스케쥴 추가 단계"})).toBeTruthy();
    expect(screen.getByRole("button",{name:"1. 기본 정보"}).getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("button",{name:"4. 저장 확인"})).toBeTruthy();
    expect(screen.queryByRole("heading",{name:"기본 정보"})).toBeNull();
    expect(screen.queryByText("멤버를 선택하면 스케쥴을 추가할 수 있어요.")).toBeNull();
    expect(screen.queryByRole("textbox",{name:"제목"})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"일정 내용 입력"}));
    fireEvent.change(await screen.findByLabelText("제목"),{target:{value:"단계 왕복 초안"}});
    expect(screen.queryByRole("checkbox",{name:"시간 미정"})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"방송 시간 입력"}));
    expect(screen.queryByRole("textbox",{name:"제목"})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"22:00"}));
    fireEvent.click(screen.getByRole("button",{name:"저장 내용 확인"}));
    const summary=await screen.findByRole("region",{name:"저장할 일정"});
    await waitFor(()=>expect(document.activeElement).toBe(screen.getByRole("group",{name:"저장 확인"})));
    expect(within(summary).getByText("단계 왕복 초안")).toBeTruthy();
    expect(within(summary).getByText("22:00")).toBeTruthy();
    const card=within(summary).getByRole("article",{name:"일정 미리보기"});
    expect(within(card).getByText("단계 왕복 초안")).toBeTruthy();
    expect(within(card).getByText("22:00")).toBeTruthy();
    expect(within(card).queryByText(member.name)).toBeNull();
    expect(fetchSchedulesMock).not.toHaveBeenCalled();expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"2. 일정 내용"}));
    expect((await screen.findByRole("textbox",{name:"제목"}) as HTMLTextAreaElement).value).toBe("단계 왕복 초안");
    fireEvent.click(screen.getByRole("button",{name:"방송 시간 입력"}));
    expect((screen.getByLabelText("방송 시작 시간") as HTMLInputElement).value).toBe("22:00");
    fireEvent.click(screen.getByRole("button",{name:"1. 기본 정보"}));
    expect(await screen.findByRole("combobox",{name:/멤버/})).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"일정 내용 입력"}));
    await saveNewSchedule();
    await waitFor(()=>expect(onSubmit).toHaveBeenCalledOnce());
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({title:"단계 왕복 초안",start_time:"22:00",member_uid:member.uid}));
  });
  it.each(["휴방","게릴라"])("%s도 시간 단계를 유지하고 해당 없음을 표시한다",async status=>{
    const {onSubmit}=renderDialog();
    fireEvent.click(screen.getByRole("button",{name:status}));
    fireEvent.click(screen.getByRole("button",{name:"방송 시간 입력"}));
    expect(screen.getByRole("button",{name:"3. 방송 시간"}).getAttribute("aria-current")).toBe("step");
    expect(screen.getByText("해당 없음")).toBeTruthy();
    expect(screen.queryByRole("checkbox",{name:"시간 미정"})).toBeNull();
    expect(screen.queryByLabelText("방송 시작 시간")).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"저장 내용 확인"}));
    expect(screen.getByRole("button",{name:"4. 저장 확인"}).getAttribute("aria-current")).toBe("step");
    expect(onSubmit).not.toHaveBeenCalled();expect(fetchSchedulesMock).not.toHaveBeenCalled();
  });
  it("기본 정보에서 Enter를 눌러도 최종 저장을 실행하지 않는다",()=>{
    const {onSubmit}=renderDialog({startStep:1});
    fireEvent.submit(screen.getByRole("combobox",{name:/멤버/}).closest("form")!);
    expect(screen.getByRole("button",{name:"2. 일정 내용"}).getAttribute("aria-current")).toBe("step");
    expect(onSubmit).not.toHaveBeenCalled();expect(fetchSchedulesMock).not.toHaveBeenCalled();
  });
  it("시간 입력에서 Enter를 눌러도 확인 화면으로만 이동한다",()=>{
    const {onSubmit}=renderDialog({startStep:3});
    fireEvent.submit(screen.getByRole("checkbox",{name:"시간 미정"}).closest("form")!);
    expect(screen.getByRole("button",{name:"4. 저장 확인"}).getAttribute("aria-current")).toBe("step");
    expect(onSubmit).not.toHaveBeenCalled();expect(fetchSchedulesMock).not.toHaveBeenCalled();
  });
  it("멤버가 없으면 기본 정보 단계에서 Enter 진행과 저장을 차단한다",()=>{
    const onSubmit=vi.fn();
    render(React.createElement(ScheduleDialog,{open:true,inputMode:"stepper",onSubmit,members:[member]}));
    const selector=screen.getByRole("combobox",{name:/멤버/});
    fireEvent.submit(selector.closest("form")!);
    expect(selector.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("멤버를 선택해주세요.")).toBeTruthy();
    expect(screen.getByRole("button",{name:"1. 기본 정보"}).getAttribute("aria-current")).toBe("step");
    expect(onSubmit).not.toHaveBeenCalled();expect(fetchSchedulesMock).not.toHaveBeenCalled();
  });
  it("저장 중에는 단계 이동과 닫기를 막고 실패 후에도 확인한 초안을 보존한다",async()=>{
    let rejectSave:(error:Error)=>void=()=>{};
    const view=renderDialog({onSubmit:()=>new Promise((_,reject)=>{rejectSave=reject;})});
    fireEvent.change(screen.getByLabelText("제목"),{target:{value:"저장 대기 중인 초안"}});
    await saveNewSchedule();
    await waitFor(()=>expect(view.onSubmit).toHaveBeenCalledOnce());
    expect(screen.getByRole("button",{name:"1. 기본 정보"}).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button",{name:"2. 일정 내용"}).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button",{name:"닫기"}));
    expect(view.onOpenChange).not.toHaveBeenCalled();
    rejectSave(new Error("offline"));
    await screen.findByRole("alert");
    expect(within(screen.getByRole("region",{name:"저장할 일정"})).getByText("저장 대기 중인 초안")).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"2. 일정 내용"}));
    expect((await screen.findByRole("textbox",{name:"제목"}) as HTMLTextAreaElement).value).toBe("저장 대기 중인 초안");
  });
  it("종료 이후 일반 입력을 막고 관리자에게 공개 예외 안내를 제공한다", () => {
    const props = { open: true, inputMode: "stepper" as const, onSubmit: vi.fn(), members: [{ ...member, code: "bing_hayu" }],
      initialMemberUid: member.uid, initialDate: new Date("2026-11-16T12:00:00+09:00") };
    const view = render(React.createElement(ScheduleDialog, props));
    expect(screen.getByText("운영 종료 이후 일정은 관리자만 변경할 수 있습니다.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "일정 내용 입력" }));
    expect(screen.getByText("선택한 날짜에 일정을 추가할 수 있는 멤버를 선택해주세요.")).toBeTruthy();
    expect(screen.getByRole("group", { name: "기본 정보" })).toBeTruthy();
    view.rerender(React.createElement(ScheduleDialog, { ...props, isAdmin: true }));
    expect(screen.getByText("운영 종료 이후 예외 일정으로 공개됩니다.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "일정 내용 입력" }).hasAttribute("disabled")).toBe(false);
  });
  beforeEach(() => { fetchSchedulesMock.mockReset().mockResolvedValue([]); });
  beforeAll(() => {
    Object.defineProperty(globalThis, "ResizeObserver", {
      configurable: true,
      value: ResizeObserverMock,
      writable: true,
    });
  });

  afterAll(() => {
    Reflect.deleteProperty(globalThis, "ResizeObserver");
  });

  afterEach(() => {
    cleanup();
  });

  it("기본 입력 화면의 멤버·날짜·상태·제목·시간을 확인하고 수정한 뒤 저장한다", async () => {
    const onSubmit = vi.fn();
    render(React.createElement(ScheduleDialog, {
      open: true, onSubmit, members: [member], initialMemberUid: member.uid,
      initialDate: new Date(2026, 5, 23, 12),
    }));
    expect(screen.queryByRole("navigation", { name: "스케쥴 추가 단계" })).toBeNull();
    expect(screen.getByRole("combobox", { name: "멤버" }).textContent).toContain(member.name);
    expect(screen.getByLabelText("날짜")).toBeTruthy();
    expect(screen.getByRole("button", { name: "방송" }).getAttribute("aria-pressed")).toBe("true");
    const input = screen.getByLabelText("제목") as HTMLTextAreaElement;
    const title = "방송 첫 줄\n방송 두 번째 줄";
    fireEvent.change(input, { target: { value: title } });
    fireEvent.click(screen.getByRole("checkbox", { name: "시간 미정" }));
    fireEvent.change(screen.getByLabelText("방송 시작 시간"), { target: { value: "21:35" } });
    fireEvent.submit(input.closest("form")!);

    const review = screen.getByRole("group", { name: "저장 확인" });
    expect(document.activeElement).toBe(review);
    expect(within(review).getByText(member.name)).toBeTruthy();
    expect(within(review).getByText("2026-06-23")).toBeTruthy();
    expect(within(review).getByText("21:35")).toBeTruthy();
    expect(within(review).getByText("방송 첫 줄 방송 두 번째 줄").textContent).toBe(title);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(fetchSchedulesMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "입력 수정" }));
    expect((screen.getByLabelText("제목") as HTMLTextAreaElement).value).toBe(title);
    expect(screen.getByDisplayValue("21:35")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "시간 미정" }));
    fireEvent.click(screen.getByRole("button", { name: "저장 내용 확인" }));
    expect(within(screen.getByRole("group", { name: "저장 확인" })).getByText("시간 미정")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "입력 수정" }));
    expect(screen.getByRole("checkbox", { name: "시간 미정" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("checkbox", { name: "시간 미정" }));
    expect(screen.getByDisplayValue("21:35")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "저장 내용 확인" }));
    fireEvent.click(screen.getByRole("button", { name: "스케쥴 추가" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      member_uid: member.uid, date: new Date(2026, 5, 23, 12), title, status: "방송", start_time: "21:35",
    })));
  });

  it.each([
    [undefined, member, "멤버를 선택해주세요."],
    [member.uid, { ...member, code: "bing_hayu" }, "선택한 날짜에 일정을 추가할 수 있는 멤버를 선택해주세요."],
  ])("각 입력 방식에서 멤버가 유효하지 않으면 다음 동작으로 오류를 표시하고 포커스를 옮긴다", (initialMemberUid, availableMember, message) => {
    for (const [inputMode, next] of [["single", "저장 내용 확인"], ["stepper", "일정 내용 입력"]] as const) {
    const onSubmit = vi.fn();
    const view = render(React.createElement(ScheduleDialog, {
      open: true, onSubmit, members: [availableMember], initialMemberUid,
      initialDate: new Date(2026, 10, 16, 12), inputMode,
    }));
    const selector = screen.getByRole("combobox", { name: "멤버" });
    const scrollIntoView = vi.fn();
    selector.scrollIntoView = scrollIntoView;
    fireEvent.click(screen.getByRole("button", { name: next }));
    expect(document.activeElement).toBe(selector);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    expect(selector.getAttribute("aria-invalid")).toBe("true");
    expect(selector.getAttribute("aria-describedby")).toBe(screen.getByText(message).id);
    expect(screen.queryByRole("group", { name: "저장 확인" })).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(fetchSchedulesMock).not.toHaveBeenCalled();
    view.unmount();
    }
  });

  it("입력 방식 변경은 열려 있는 초안을 유지하고 다음 진입부터 적용된다", () => {
    const props = { onSubmit: vi.fn(), members: [member], initialMemberUid: member.uid };
    const view = render(React.createElement(ScheduleDialog, { ...props, open: true }));
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "작성 중" } });
    const resolveInputMode = vi.fn(async () => "stepper" as const);
    view.rerender(React.createElement(ScheduleDialog, { ...props, open: true, inputMode: "stepper", resolveInputMode }));
    expect(screen.getByDisplayValue("작성 중")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "스케쥴 추가 단계" })).toBeNull();
    expect(screen.queryByText("일정 추가 방식을 불러오는 중…")).toBeNull();
    expect(resolveInputMode).not.toHaveBeenCalled();
    view.rerender(React.createElement(ScheduleDialog, { ...props, open: false, inputMode: "stepper" }));
    view.rerender(React.createElement(ScheduleDialog, { ...props, open: true, inputMode: "stepper" }));
    expect(screen.getByRole("navigation", { name: "스케쥴 추가 단계" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "일정 내용 입력" }));
    expect(screen.queryByDisplayValue("작성 중")).toBeNull();
  });

  it("계정 설정을 처음 불러오는 동안 입력을 열지 않고 응답의 단계별 입력으로 시작한다", async () => {
    const props = { open: true, onSubmit: vi.fn(), onOpenChange: vi.fn(), members: [member], initialMemberUid: member.uid };
    let complete!: (value: "stepper") => void;
    const pending = new Promise<"stepper">(resolve => { complete = resolve; });
    const resolveInputMode = vi.fn(() => pending);
    const view = render(React.createElement(ScheduleDialog, { ...props, resolveInputMode }));
    expect(screen.getByRole("status").textContent).toBe("일정 추가 방식을 불러오는 중…");
    expect(screen.queryByRole("combobox", { name: "멤버" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    await waitFor(() => expect(props.onOpenChange).toHaveBeenCalledWith(false));
    view.rerender(React.createElement(ScheduleDialog, { ...props, open: false, resolveInputMode }));
    view.rerender(React.createElement(ScheduleDialog, { ...props, resolveInputMode }));
    await act(async () => { complete("stepper"); });
    expect(await screen.findByRole("navigation", { name: "스케쥴 추가 단계" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "멤버" }).textContent).toContain(member.name);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("한 화면의 삭제 영향 확인을 취소하면 초안을 보존하고 재시도는 한 번만 저장한다", async () => {
    fetchSchedulesMock.mockResolvedValue([{ ...schedule, status: "휴방", title: "삭제될 휴방" }]);
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    render(React.createElement(ScheduleDialog, {
      open: true, onSubmit, members: [member], initialMemberUid: member.uid,
    }));
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "새 방송" } });
    fireEvent.click(screen.getByRole("button", { name: "저장 내용 확인" }));
    const save = screen.getByRole("button", { name: "스케쥴 추가" });
    fireEvent.click(save);
    const conflict = await screen.findByRole("alertdialog");
    expect(within(conflict).getByText(/삭제될 휴방/)).toBeTruthy();
    fireEvent.click(within(conflict).getByRole("button", { name: "취소" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(within(screen.getByRole("group", { name: "저장 확인" })).getByText("새 방송")).toBeTruthy();
    fireEvent.click(save);
    fireEvent.click(await screen.findByRole("button", { name: "삭제 후 저장" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("저장 결과를 확인하지 못했습니다"));

    const retry = screen.getByRole("button", { name: "저장 다시 확인" });
    const form = retry.closest("form")!;
    act(() => {
      fireEvent.click(retry);
      fireEvent.submit(form);
    });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(fetchSchedulesMock).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[1][0]).toEqual(onSubmit.mock.calls[0][0]);
    expect(onSubmit.mock.calls[1][0]).toMatchObject({
      title: "새 방송",
      confirmedConflicts: [[schedule.id, "휴방", schedule.start_time, "삭제될 휴방"]],
    });
  });

  it("신규 스케쥴은 시간 미정으로 시작하고 시간 없이 저장한다", async () => {
    const { onSubmit } = renderDialog({startStep:3});

    const timeUndecided = await screen.findByRole("checkbox", {
      name: "시간 미정",
    });
    expect(screen.queryByDisplayValue("00:00")).toBeNull();

    expect(timeUndecided.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/아직 정해지지 않았어요/)).toBeTruthy();

    await saveNewSchedule();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        member_uid: member.uid,
        start_time: null,
        status: "방송",
      }),
    );
  });

  it("이미지에서 저장한 여러 줄 제목을 정상 재편집과 제출에서도 보존한다", async () => {
    const title = "문 스위퍼즈\nw. 합방 멤버";
    const { onSubmit } = renderDialog({ schedule: { ...schedule, title } });
    const input = await screen.findByLabelText("제목") as HTMLTextAreaElement;
    expect(input.value).toBe(title);
    fireEvent.change(input, { target: { value: `${title}\n추가 설명` } });
    fireEvent.click(screen.getByRole("button", { name: "수정 저장" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ id: schedule.id, title: `${title}\n추가 설명` }));
  });

  it("빠른 시간 선택지를 낮/저녁 시간대에 맞게 표시한다", () => {
    renderDialog({startStep:3});

    const dayGroup = screen.getByText("낮 시간대").closest("div");
    const eveningGroup = screen.getByText("저녁 시간대").closest("div");

    expect(dayGroup?.textContent).toContain("08:00");
    expect(dayGroup?.textContent).toContain("12:00");
    expect(dayGroup?.textContent).not.toContain("15:00");
    expect(eveningGroup?.textContent).toContain("15:00");
    expect(eveningGroup?.textContent).toContain("22:00");
  });

  it("빠른 시간 선택 시 시간 미정을 해제하고 선택한 시간으로 저장한다", async () => {
    const { onSubmit } = renderDialog({startStep:3});

    fireEvent.click(screen.getByRole("button", { name: "22:00" }));

    const timeUndecided = screen.getByRole("checkbox", { name: "시간 미정" });
    const timeInput = screen.getByDisplayValue("22:00") as HTMLInputElement;

    expect(timeUndecided.getAttribute("aria-checked")).toBe("false");
    expect(timeInput.disabled).toBe(false);

    await saveNewSchedule();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        start_time: "22:00",
        status: "방송",
      }),
    );
  });

  it.each(["휴방", "게릴라"])("방송 초안을 %s 왕복 후에도 복원한다", async (status) => {
    const { onSubmit } = renderDialog();
    fireEvent.change(screen.getByLabelText(/제목/), { target: { value: "보존할 방송" } });
    fireEvent.click(screen.getByRole("button",{name:"방송 시간 입력"}));
    fireEvent.click(screen.getByRole("checkbox", { name: "시간 미정" }));
    fireEvent.change(screen.getByLabelText("방송 시작 시간"), { target: { value: "19:30" } });
    fireEvent.click(screen.getByRole("button",{name:"2. 일정 내용"}));
    fireEvent.click(screen.getByRole("button", { name: status }));
    fireEvent.change(screen.getByLabelText(/제목/), { target: { value: "별도 상태 초안" } });
    fireEvent.click(screen.getByRole("button", { name: "방송" }));
    expect(screen.getByDisplayValue("보존할 방송")).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"방송 시간 입력"}));
    expect(screen.getByDisplayValue("19:30")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "시간 미정" }).getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("button",{name:"2. 일정 내용"}));
    fireEvent.click(screen.getByRole("button", { name: status }));
    expect(screen.getByDisplayValue("별도 상태 초안")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "방송" }));
    await saveNewSchedule();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: "보존할 방송", start_time: "19:30" })));
  });

  it("멤버 선택값에 오시마크를 표시한다", () => {
    renderDialog({startStep:1});
    expect(screen.getByRole("combobox", { name: /멤버/ }).textContent).toContain("🌙");
  });

  it("휴방의 삭제 대상이 없으면 삭제 대신 저장으로 확인한다", async () => {
    const { onSubmit } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "휴방" }));
    await saveNewSchedule();
    expect(await screen.findByText(/기존 일정 변경 없음/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "삭제 후 저장" })).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "휴방 저장" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  });

  it("방송 저장도 다른 멤버·방송·수정 대상을 제외한 삭제 목록을 확인한다", async () => {
    fetchSchedulesMock.mockResolvedValue([
      schedule,
      { ...schedule, id: 11, title: "삭제될 휴방", status: "휴방", start_time: null },
      { ...schedule, id: 12, title: "유지할 방송" },
      { ...schedule, id: 13, member_uid: 2, title: "다른 멤버", status: "게릴라" },
    ]);
    const { onSubmit } = renderDialog({ schedule });
    fireEvent.click(screen.getByRole("button", { name: "수정 저장" }));
    expect(await screen.findByRole("heading", { name: "기존 일정 1건 삭제 확인" })).toBeTruthy();
    expect(screen.getByText(/삭제될 휴방/)).toBeTruthy();
    expect(screen.queryByText(/유지할 방송/)).toBeNull();
    expect(screen.queryByText(/다른 멤버/)).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "삭제 후 저장" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  });

  it("영향 조회 실패에서는 저장을 막고 입력을 유지한 채 다시 조회한다", async () => {
    fetchSchedulesMock.mockRejectedValueOnce(new Error("offline"));
    const { onSubmit } = renderDialog();
    fireEvent.change(screen.getByLabelText(/제목/), { target: { value: "유지할 입력" } });
    await saveNewSchedule();
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("영향을 확인하지 못했습니다"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(within(screen.getByRole("region",{name:"저장할 일정"})).getByText("유지할 입력")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "다시 조회하고 저장" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(fetchSchedulesMock).toHaveBeenCalledTimes(2);
  });

  it("저장 실패 시 폼에서 재시도를 안내하고 초안을 유지한다", async () => {
    const { onSubmit } = renderDialog({ onSubmit: async () => { throw new Error("offline"); } });
    fireEvent.change(screen.getByLabelText(/제목/), { target: { value: "재시도할 입력" } });
    await saveNewSchedule();
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("저장 결과를 확인하지 못했습니다"));
    expect(within(screen.getByRole("region",{name:"저장할 일정"})).getByText("재시도할 입력")).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("결과가 불명인 초안을 수정하면 최초 요청을 복구하고 같은 일정 ID에 저장한다", async () => {
    const receipt = { success: true, action: "create", scheduleId: 41, deletedIds: [] };
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("응답 유실"))
      .mockRejectedValueOnce(new ApiError("세션 확인 실패", 403))
      .mockResolvedValueOnce(receipt).mockResolvedValueOnce({ ...receipt, action: "update" });
    fetchSchedulesMock.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("일시적인 조회 실패")).mockResolvedValueOnce([]);
    const onOpenChange = vi.fn();
    render(React.createElement(ScheduleDialog, { open: true, onOpenChange, onSubmit, members: [member], initialMemberUid: member.uid }));
    const editTitle = (value: string) => fireEvent.change(screen.getByLabelText("제목"), { target: { value } });
    const save = () => {
      fireEvent.click(screen.getByRole("button", { name: "저장 내용 확인" }));
      fireEvent.click(screen.getByRole("button", { name: "스케쥴 추가" }));
    };
    editTitle("원래 제목");
    save();
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "입력 수정" }));
    editTitle("수정 제목");
    save();
    await screen.findByText(/저장 결과를 확인하지 못했습니다/);
    fireEvent.click(screen.getByRole("button", { name: "다시 조회하고 저장" }));
    await screen.findByText(/기존 일정의 영향을 확인하지 못했습니다/);
    expect(onSubmit.mock.calls[1]).toEqual(onSubmit.mock.calls[0]);
    expect(onSubmit.mock.calls[2]).toEqual(onSubmit.mock.calls[0]);
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "다시 조회하고 저장" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSubmit).toHaveBeenCalledTimes(4);
    expect(onSubmit.mock.calls[3][0]).toMatchObject({ id: 41, title: "수정 제목" });
  });

  it("초안 수정 후 미확정 이전 삭제가 실행될 수 있음을 다시 확인받는다", async () => {
    fetchSchedulesMock.mockResolvedValueOnce([schedule]).mockResolvedValueOnce([]);
    const onSubmit = vi.fn()
      .mockRejectedValueOnce(new Error("응답 유실"))
      .mockResolvedValueOnce({ success: true, action: "create", scheduleId: 41, deletedIds: [schedule.id] })
      .mockResolvedValueOnce({ success: true, action: "update", scheduleId: 41, deletedIds: [] });
    render(React.createElement(ScheduleDialog, { open: true, onSubmit, members: [member], initialMemberUid: member.uid }));
    const save = () => {
      fireEvent.click(screen.getByRole("button", { name: "저장 내용 확인" }));
      fireEvent.click(screen.getByRole("button", { name: "스케쥴 추가" }));
    };
    fireEvent.click(screen.getByRole("button", { name: "휴방" }));
    save();
    fireEvent.click(await screen.findByRole("button", { name: "삭제 후 저장" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "입력 수정" }));
    fireEvent.click(screen.getByRole("button", { name: /^방송$/ }));
    save();
    const confirmation = screen.getByRole("alertdialog", { name: "이전 저장의 삭제 영향 다시 확인" });
    expect(within(confirmation).getByText(/테스트 방송/)).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledOnce();
    fireEvent.click(within(confirmation).getByRole("button", { name: "취소" }));
    expect(onSubmit).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "스케쥴 추가" }));
    fireEvent.click(screen.getByRole("button", { name: "이전 삭제 포함 저장 다시 요청" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(3));
    expect(onSubmit.mock.calls[1]).toEqual(onSubmit.mock.calls[0]);
    expect(onSubmit.mock.calls[2][0]).toMatchObject({ id: 41, status: "방송" });
  });

  it("삭제 목록이 바뀌면 새 목록을 읽고 다시 확인받은 후에만 저장한다", async () => {
    const prior = { ...schedule, title: "처음 확인한 방송" };
    const added = { ...prior, id: prior.id + 1, title: "나중에 추가한 방송" };
    fetchSchedulesMock.mockResolvedValueOnce([prior]).mockResolvedValueOnce([prior, added]);
    const onSubmit = vi.fn()
      .mockRejectedValueOnce(new ApiError("기존 일정이 바뀌었습니다.", 409, { code: SCHEDULE_SAVE_CONFLICT.changed }))
      .mockResolvedValueOnce(undefined);
    render(React.createElement(ScheduleDialog, { open: true, members: [member], initialMemberUid: member.uid, onSubmit }));
    fireEvent.click(screen.getByRole("button", { name: "휴방" }));
    fireEvent.change(screen.getByLabelText("제목"), { target: { value: "유지할 휴방 초안" } });
    fireEvent.click(screen.getByRole("button", { name: "저장 내용 확인" }));
    fireEvent.click(screen.getByRole("button", { name: "스케쥴 추가" }));
    fireEvent.click(await screen.findByRole("button", { name: "삭제 후 저장" }));
    expect((await screen.findByRole("alert")).textContent).toContain("기존 일정이 바뀌었습니다.");
    fireEvent.click(screen.getByRole("button", { name: "다시 조회하고 저장" }));
    const next = await screen.findByRole("alertdialog");
    expect(within(next).getByText(/나중에 추가한 방송/)).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledOnce();
    fireEvent.click(within(next).getByRole("button", { name: "삭제 후 저장" }));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({
      title: "유지할 휴방 초안",
      confirmedConflicts: [
        [prior.id, prior.status, prior.start_time, prior.title],
        [added.id, added.status, added.start_time, added.title],
      ],
    })));
  });

  it.each([
    ["CONTENT_MOVED","이 자료는 LuvDia Schedule로 이동했습니다. LuvDia에서 로그인한 뒤 편집해 주세요."],
    ["CONTENT_CONFLICT","동시 변경이 발생했습니다. 최신 상태를 확인한 뒤 다시 저장해 주세요."],
    ["CONTENT_CONFLICT","다른 저장으로 일정이 변경되었습니다. 변경 내용을 확인해 주세요."],
  ])("%s 응답을 저장 성공으로 표시하지 않고 실제 후속 조치를 안내한다",async(code,message)=>{
    const {onSubmit}=renderDialog({onSubmit:async()=>{throw new ApiError(message,409,{code});}});
    fireEvent.change(screen.getByLabelText(/제목/),{target:{value:"보존할 이전 사이트 초안"}});
    await saveNewSchedule();
    expect(await screen.findByRole("alert")).toHaveProperty("textContent",expect.stringContaining(message));
    expect(within(screen.getByRole("region",{name:"저장할 일정"})).getByText("보존할 이전 사이트 초안")).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("추가 모드에서도 미정 상태를 표시하지 않는다", () => {
    renderDialog();

    expect(screen.queryByRole("button", { name: "미정" })).toBeNull();
    expect(screen.getByRole("button", { name: "방송" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "휴방" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "게릴라" })).toBeTruthy();
  });

  it("닫기 취소 시 편집 내용을 보존하고 원래 값으로 복구하면 확인 없이 닫는다", async () => {
    const confirm = vi.fn().mockResolvedValue(false);
    const onOpenChange = vi.fn();
    render(React.createElement(UnsavedChangesContext.Provider, { value: { register: vi.fn(), confirm } },
      React.createElement(ScheduleDialog, { open: true, schedule, members: [member], onSubmit: vi.fn(), onOpenChange })));
    const input = screen.getByDisplayValue("테스트 방송");
    fireEvent.change(input, { target: { value: "보존할 제목" } });
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(onOpenChange).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe("보존할 제목");
    fireEvent.change(input, { target: { value: "테스트 방송" } });
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("수정 모드에서는 미정 상태를 숨기고 삭제 액션을 명확히 표시한다", () => {
    renderDialog({ schedule });

    expect(screen.queryByRole("button", { name: "미정" })).toBeNull();
    expect(screen.getByRole("button", { name: "방송" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "휴방" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "게릴라" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "스케쥴 삭제" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "수정 저장" })).toBeTruthy();
  });
});
