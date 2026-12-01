// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemberFixture } from "@/test/member-fixtures";
import type { ScheduleItem } from "@/features/schedules";
import { WeeklyGridDayCell } from "./weekly-grid-day-cell";
import React from "react";
beforeEach(() => vi.stubGlobal("React", React));
vi.mock("@/shared/config/site", () => ({ site: { id: "luvdia" } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("종료 이후 빈 칸에서 일정 추가를 제공하지 않는다", () => {
  render(<WeeklyGridDayCell day={new Date("2026-11-16T12:00:00+09:00")}
    member={createMemberFixture({ code: "bing_hayu" })} schedules={[]}
    mainColor="#ffffff" subColor="#ffffff" onAddSchedule={vi.fn()} onEditSchedule={vi.fn()} />);
  expect(screen.queryByRole("button")).toBeNull();
});

it("휴방만 있는 칸은 멤버색을 빼고 같은 날 방송이 있으면 멤버색을 유지한다", () => {
  const props = {
    day: new Date(2026, 10, 30),
    member: createMemberFixture({ code: "on_haru" }),
    mainColor: "#da5ea5",
    subColor: "#c9eacb",
    onAddSchedule: vi.fn(),
    onEditSchedule: vi.fn(),
  };
  const off: ScheduleItem = {
    id: 1, member_uid: props.member.uid, date: "2026-11-30", start_time: null,
    title: "정기 휴일", status: "휴방", created_at: null,
  };
  const broadcast: ScheduleItem = { ...off, id: 2, title: "저녁 방송", status: "방송", start_time: "20:00" };
  const { rerender } = render(<WeeklyGridDayCell {...props} schedules={[off]} />);
  const cell = screen.getByRole("button", { name: "휴방 정기 휴일" }).parentElement!;

  expect(screen.getByText("휴방")).toBeTruthy();
  expect(cell.style.backgroundColor).toBe("");

  rerender(<WeeklyGridDayCell {...props} schedules={[off, broadcast]} />);
  expect(screen.getByRole("button", { name: "방송 저녁 방송 20:00" })).toBeTruthy();
  expect(cell.style.backgroundColor).toContain("201, 234, 203");
});
