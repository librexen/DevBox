import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GlobalShortcut } from "../../src/settings/GlobalShortcut";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), isTauri: () => true }));

const initial = { current: "alt+KeyD", defaultShortcut: "alt+KeyD", registered: true, isMac: true };
const modified = { ...initial, current: "control+alt+KeyK" };

describe("全局快捷键", () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset().mockImplementation(async command =>
      command === "get_global_shortcut" ? initial : undefined
    );
  });

  it("shows selection support on Windows and Linux with the Alt shortcut", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({ ...initial, isMac: false });
    render(<GlobalShortcut />);
    expect(await screen.findByLabelText("当前快捷键")).toHaveTextContent("AltD");
    expect(screen.getByText("唤起 DevBox 并识别选中的文本")).toBeVisible();
  });

  it("records physical keys, saves, and resets the active shortcut", async () => {
    const user = userEvent.setup();
    render(<GlobalShortcut />);
    await user.click(await screen.findByText("修改"));
    expect(invoke).toHaveBeenCalledWith("set_shortcut_recording", { recording: true });
    fireEvent.keyDown(window, { key: "˚", code: "KeyK", altKey: true, ctrlKey: true });
    expect(screen.getByLabelText("主键")).toHaveValue("KeyK");
    vi.mocked(invoke).mockResolvedValueOnce(modified);
    await user.click(screen.getByText("保存"));
    expect(invoke).toHaveBeenCalledWith("set_global_shortcut", { shortcut: "control+alt+KeyK" });
    expect(invoke).toHaveBeenCalledWith("set_shortcut_recording", { recording: false });
    expect(screen.getByLabelText("当前快捷键")).toHaveTextContent("Control⌥ OptionK");
    vi.mocked(invoke).mockResolvedValueOnce(initial);
    await user.click(screen.getByRole("button", { name: /恢复默认/ }));
    expect(invoke).toHaveBeenCalledWith("set_global_shortcut", { shortcut: "alt+KeyD" });
    expect(screen.queryByText(/恢复默认/)).not.toBeInTheDocument();
  });

  it("lets the user choose with a mouse and keeps the previous setting on conflicts", async () => {
    const user = userEvent.setup();
    render(<GlobalShortcut />);
    await user.click(await screen.findByText("修改"));
    await user.click(screen.getByRole("button", { name: /Option/ }));
    expect(screen.getByText("保存")).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Command/ }));
    await user.selectOptions(screen.getByLabelText("主键"), "Space");
    vi.mocked(invoke).mockRejectedValueOnce("快捷键已被占用");
    await user.click(screen.getByText("保存"));
    expect(invoke).toHaveBeenCalledWith("set_global_shortcut", { shortcut: "super+Space" });
    expect(screen.getByRole("alert")).toHaveTextContent("已被占用");
    expect(screen.getByLabelText("当前快捷键")).toHaveTextContent("OptionD");
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("主键")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an unavailable startup binding and lets the user retry", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({ ...modified, registered: false });
    const user = userEvent.setup();
    render(<GlobalShortcut />);
    expect(await screen.findByRole("alert")).toHaveTextContent("未注册成功");
    await user.click(screen.getByText("修改"));
    vi.mocked(invoke).mockResolvedValueOnce(modified);
    await user.click(screen.getByText("保存"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
