import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import RegexTool from "../../src/tools/regex/Tool";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("cancels stale matches, terminates slow expressions and recovers on the next edit", () => {
  vi.useFakeTimers();
  const instances: FakeWorker[] = [];
  class FakeWorker {
    constructor() { instances.push(this); }
    postMessage = vi.fn();
    terminate = vi.fn();
    onmessage?: (event: MessageEvent) => void;
  }
  vi.stubGlobal("Worker", FakeWorker);
  render(<RegexTool />);
  const pattern = screen.getByLabelText("正则表达式");
  act(() => vi.advanceTimersByTime(150));
  fireEvent.change(pattern, { target: { value: "test" } });
  expect(instances[0].terminate).toHaveBeenCalledOnce();
  act(() => vi.advanceTimersByTime(1200));
  expect(instances[1].terminate).toHaveBeenCalledOnce();
  expect(screen.getByRole("alert")).toHaveTextContent("已停止");
  fireEvent.change(pattern, { target: { value: "abc" } });
  act(() => vi.advanceTimersByTime(150));
  act(() => instances[2].onmessage?.(new MessageEvent("message", { data: { value: { matches: [], truncated: false } } })));
  expect(screen.getByRole("status")).toHaveTextContent("共匹配 0 项");
  expect(instances[2].terminate).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alert")).toBeNull();
});
