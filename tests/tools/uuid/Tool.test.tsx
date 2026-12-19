import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import UuidTool from "../../../src/tools/uuid/Tool";
import { generateUuids } from "../../../src/tools/uuid/logic";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: vi.fn(() => false), invoke: vi.fn() }));

const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const output = () => screen.getByRole("region", { name: "UUID 生成" }).querySelector("pre")?.textContent;
const count = () => screen.getByRole("spinbutton", { name: "数量" });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("UUID generation", () => {
  it("sets version and variant bits when randomUUID is unavailable", () => {
    vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(255) });
    expect(generateUuids(1)).toEqual(["ffffffff-ffff-4fff-bfff-ffffffffffff"]);
  });

  it("starts with one lowercase UUID v4 and regenerates the requested batch", async () => {
    const user = userEvent.setup();
    render(<UuidTool />);
    expect(count()).toHaveValue(1);
    expect(output()).toMatch(v4);
    fireEvent.change(count(), { target: { value: "100" } });
    const first = output()!.split("\n");
    expect(new Set(first).size).toBe(100);
    expect(first.every(uuid => v4.test(uuid))).toBe(true);
    await user.click(screen.getByRole("button", { name: "重新生成" }));
    expect(output()!.split("\n")).toHaveLength(100);
    expect(output()).not.toBe(first.join("\n"));
  });

  it("clears stale results on invalid input and recovers when corrected", () => {
    render(<UuidTool />);
    for (const value of ["", "0", "1.5", "101"]) {
      fireEvent.change(count(), { target: { value } });
      expect(screen.getByText(/数量必须/)).toBeInTheDocument();
      expect(output()).toBeUndefined();
      expect(screen.getByRole("button", { name: "复制全部" })).toBeDisabled();
    }
    fireEvent.change(count(), { target: { value: "1" } });
    expect(output()).toMatch(v4);
  });

  it("changes the format without regenerating and copies the visible lines", async () => {
    const user = userEvent.setup();
    render(<UuidTool />);
    fireEvent.change(count(), { target: { value: "3" } });
    const original = output()!;
    await user.click(screen.getByRole("checkbox", { name: "保留连字符" }));
    expect(output()).toBe(original.replaceAll("-", ""));
    await user.click(screen.getByRole("checkbox", { name: "大写字母" }));
    expect(output()).toBe(original.replaceAll("-", "").toUpperCase());
    await user.click(screen.getByRole("button", { name: "复制全部" }));
    expect(await navigator.clipboard.readText()).toBe(output());
    expect(screen.getByRole("button", { name: "已复制" })).toBeEnabled();
    await user.click(screen.getByRole("checkbox", { name: "保留连字符" }));
    expect(output()).toBe(original.toUpperCase());
    expect(screen.getByRole("button", { name: "复制全部" })).toBeEnabled();
  });

  it("keeps the output available if the desktop clipboard fails", async () => {
    const user = userEvent.setup();
    vi.mocked(isTauri).mockReturnValueOnce(true);
    vi.mocked(invoke).mockRejectedValueOnce(new Error("denied"));
    render(<UuidTool />);
    const original = output();
    await user.click(screen.getByRole("button", { name: "复制全部" }));
    expect(invoke).toHaveBeenCalledWith("plugin:clipboard-manager|write_text", { text: original });
    expect(screen.getByText(/复制失败/)).toBeInTheDocument();
    expect(output()).toBe(original);
  });
});
