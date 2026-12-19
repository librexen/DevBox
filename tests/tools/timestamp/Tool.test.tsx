import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import TimestampTool from "../../../src/tools/timestamp/Tool";

const stamp = () => screen.getByRole("textbox", { name: "时间戳" });
const unit = () => screen.getByRole("combobox", { name: "时间戳单位" });
const row = (zone: string) => within(screen.getByRole("group", { name: zone }));
const part = (name: string, zone = "本地时间") => row(zone).getByRole("textbox", { name });
const values = (zone = "本地时间") => row(zone).getAllByRole("textbox").map(input => (input as HTMLInputElement).value);
const utc = () => values("UTC 时间");
const change = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

afterEach(() => { vi.useRealTimers(); });

describe("timestamp conversion", () => {
  it("respects manual units and changes the display without losing milliseconds", async () => {
    const user = userEvent.setup();
    const date = new Date(2024, 1, 29, 15, 4, 5, 6);
    const { container } = render(<TimestampTool initialInput={date.getTime()} />);
    expect(screen.getAllByRole("textbox")).toHaveLength(15);
    expect(container.querySelector("dl")).toBeNull();
    expect(values()).toEqual(["2024", "02", "29", "15", "04", "05", "006"]);
    const originalUtc = utc();
    await user.selectOptions(unit(), "seconds");
    expect(stamp()).toHaveValue(String(Math.floor(date.getTime() / 1000)));
    expect(utc()).toEqual(originalUtc);
    await user.selectOptions(unit(), "milliseconds");
    expect(stamp()).toHaveValue(String(date.getTime()));

    change(stamp(), "1700000000");
    expect(unit()).toHaveValue("milliseconds");
    expect(utc()[0]).toBe("1970");
    change(stamp(), date.toISOString());
    expect(values()).toEqual(["2024", "02", "29", "15", "04", "05", "006"]);
    change(stamp(), "");
    expect(values()).toEqual(Array(7).fill(""));
    expect(utc()).toEqual(Array(7).fill(""));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("detects pasted timestamps, overriding the last unit and replacing the prior timestamp", async () => {
    const user = userEvent.setup();
    render(<TimestampTool />);
    await user.click(stamp());
    await user.paste(" 1700000000\n");
    expect(unit()).toHaveValue("seconds");
    expect(stamp()).toHaveValue("1700000000");
    expect(utc()).toEqual(["2023", "11", "14", "22", "13", "20", "000"]);
    await user.paste("1700000000123");
    expect(unit()).toHaveValue("milliseconds");
    expect(utc().at(-1)).toBe("123");
    await user.paste("-1000000000");
    expect(unit()).toHaveValue("seconds");
    expect(utc()[0]).toBe("1938");
    await user.paste("86400");
    expect(utc()).toEqual(["1970", "01", "02", "00", "00", "00", "000"]);
    change(stamp(), "1700000000000");
    expect(screen.getByRole("alert")).toHaveTextContent("请检查时间戳和单位");
    await user.selectOptions(unit(), "milliseconds");
    expect(utc()[0]).toBe("2023");
  });

  it("syncs all seven local components with the timestamp and UTC, and accepts partial drafts", async () => {
    const user = userEvent.setup();
    render(<TimestampTool initialInput="" />);
    for (const [name, text] of Object.entries({
      年: "2026", 月: "12", 日: "17", 时: "9", 分: "5", 秒: "42", 毫秒: "7"
    })) {
      await user.type(part(name), text);
    }
    await user.tab();
    const date = new Date(2026, 11, 17, 9, 5, 42, 7);
    expect(values()).toEqual(["2026", "12", "17", "09", "05", "42", "007"]);
    expect(stamp()).toHaveValue(String(date.getTime()));
    expect(utc()).toEqual(date.toISOString().match(/\d+/g));
    await user.clear(part("日"));
    expect(stamp()).toHaveValue("");
    expect(utc()).toEqual(Array(7).fill(""));
    expect(part("年")).toHaveValue("2026");
    await user.type(part("日"), "a8");
    expect(stamp()).toHaveValue(String(new Date(2026, 11, 8, 9, 5, 42, 7).getTime()));
  });

  it("converts UTC edits back into local time and keeps the selected unit", () => {
    render(<TimestampTool initialInput="1700000000" />);
    for (const [name, text] of Object.entries({
      年: "2025", 月: "12", 日: "31", 时: "23", 分: "59", 秒: "59", 毫秒: "012"
    })) {
      change(part(name, "UTC 时间"), text);
    }
    const date = new Date("2025-12-31T23:59:59.012Z");
    expect(unit()).toHaveValue("seconds");
    expect(stamp()).toHaveValue(String(Math.floor(date.getTime() / 1000)));
    expect(values().map(Number)).toEqual([date.getFullYear(), date.getMonth() + 1, date.getDate(),
      date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()]);
    change(unit(), "milliseconds");
    expect(stamp()).toHaveValue(String(date.getTime()));
  });

  it.each(["本地时间", "UTC 时间"])("rejects impossible dates without losing the draft in %s", (zone) => {
    render(<TimestampTool initialInput={Date.UTC(2024, 1, 29, 12)} />);
    change(part("月", zone), "02");
    change(part("日", zone), "29");
    change(part("年", zone), "2025");
    expect(screen.getByRole("alert")).toHaveTextContent("不存在");
    expect(part("日", zone)).toHaveValue("29");
    expect(stamp()).toHaveValue("");
    change(part("日", zone), "28");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    change(part("时", zone), "24");
    expect(screen.getByRole("alert")).toHaveTextContent("0–23");
    change(part("时", zone), "23");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("aligns ticks with wall-clock seconds across midnight and freezes on pause", () => {
    vi.useFakeTimers();
    const midnight = new Date(2027, 0, 1).getTime();
    vi.setSystemTime(midnight - 100);
    const { unmount } = render(<TimestampTool />);
    advance(50);
    expect(stamp()).toHaveValue(String(midnight - 100));
    click("播放");
    expect(stamp()).toHaveValue(String(midnight - 1000));
    advance(49);
    expect(stamp()).toHaveValue(String(midnight - 1000));
    advance(1);
    expect(values()).toEqual(["2027", "01", "01", "00", "00", "00", "000"]);
    expect(utc().at(-1)).toBe("000");
    advance(999);
    expect(stamp()).toHaveValue(String(midnight));
    change(unit(), "seconds");
    advance(1);
    expect(stamp()).toHaveValue(String(midnight / 1000 + 1));
    click("暂停");
    advance(2500);
    expect(stamp()).toHaveValue(String(midnight / 1000 + 1));
    expect(part("秒")).toHaveValue("01");
    click("播放");
    expect(stamp()).toHaveValue(String(midnight / 1000 + 3));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("suspends background ticks and catches up only if playback was active", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1700000000000);
    const { rerender } = render(<TimestampTool />);
    click("播放");
    rerender(<TimestampTool active={false} />);
    expect(vi.getTimerCount()).toBe(0);
    advance(3000);
    rerender(<TimestampTool active />);
    expect(stamp()).toHaveValue("1700000003000");
    change(stamp(), "123");
    rerender(<TimestampTool active={false} />);
    advance(1000);
    rerender(<TimestampTool active />);
    expect(stamp()).toHaveValue("123");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("pauses for editing in any row", () => {
    vi.useFakeTimers();
    render(<TimestampTool />);
    for (const zone of ["本地时间", "UTC 时间"]) {
      click("播放");
      change(part("毫秒", zone), "123");
      advance(1500);
      expect(part("毫秒")).toHaveValue("123");
      expect(utc().at(-1)).toBe("123");
    }
    click("播放");
    change(stamp(), "1700000000000");
    advance(1000);
    expect(stamp()).toHaveValue("1700000000000");
    expect(screen.getByRole("button", { name: "播放" })).toBeInTheDocument();
  });
});
