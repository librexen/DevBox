import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { isTauri } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../src/app/App";
import { version } from "../../package.json";

type ShortcutSelectionEvent = {
  payload: {
    ok: boolean;
    text?: string;
    reason?: string;
    restoredClipboard: boolean;
  };
};

let shortcutSelectionListener: ((event: ShortcutSelectionEvent) => void) | undefined;
let openSettingsListener: (() => void) | undefined;

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(async () => ({ current: "alt+KeyD", defaultShortcut: "alt+KeyD", isMac: true, registered: true }))
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn((eventName: string, listener: (event: ShortcutSelectionEvent) => void) => {
    if (eventName === "shortcut-selection") shortcutSelectionListener = listener;
    if (eventName === "open-settings") openSettingsListener = listener as () => void;
    return Promise.resolve(() => undefined);
  })
}));

vi.mock("@uiw/react-codemirror", () => ({
  default: ({
    value,
    onChange,
    "aria-label": ariaLabel
  }: {
    value: string;
    onChange: (value: string) => void;
    "aria-label"?: string;
  }) => (
    <textarea
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  )
}));

describe("App shell", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    shortcutSelectionListener = undefined;
    openSettingsListener = undefined;
  });

  it("keeps independent drafts through the sidebar, home and settings until the app exits", async () => {
    const { unmount } = render(<App />);
    const open = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    open("JSON 格式化");
    const json = await screen.findByLabelText("JSON 输入");
    fireEvent.change(json, { target: { value: '{"private":' } });
    open("切换 URL 编码解码");
    expect(json).not.toBeVisible();
    fireEvent.change(screen.getByLabelText("URL 编码"), { target: { value: "%2f%" } });
    open("设置");
    await screen.findByLabelText("当前快捷键");
    open("首页");
    open("JSON 格式化");
    expect(await screen.findByLabelText("JSON 输入")).toHaveValue('{"private":');
    open("切换 URL 编码解码");
    expect(screen.getByLabelText("URL 编码")).toHaveValue("%2f%");
    expect(screen.getByLabelText("URL 编码")).toHaveAttribute("aria-invalid", "true");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    unmount();
    render(<App />);
    open("JSON 格式化");
    expect(await screen.findByLabelText("JSON 输入")).toHaveValue("");
    open("切换 URL 编码解码");
    expect(screen.getByLabelText("URL 编码")).toHaveValue("");
  });

  it("preserves an edited shortcut import across other selections and an empty shortcut", async () => {
    render(<App />);
    function select(text: string) {
      act(() => shortcutSelectionListener?.({
        payload: { ok: Boolean(text), text, reason: text ? undefined : "empty_selection", restoredClipboard: true }
      }));
    }
    select('{"first":1}');
    fireEvent.change(await screen.findByLabelText("JSON 输入"), { target: { value: '{"edited":2}' } });
    select("1700000000");
    fireEvent.change(screen.getByLabelText("时间戳"), { target: { value: "1700000001" } });
    select("");
    expect(screen.getByPlaceholderText("搜索工具...")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "切换 JSON 格式化" }));
    expect(await screen.findByLabelText("JSON 输入")).toHaveValue('{"edited":2}');
    fireEvent.click(screen.getByRole("button", { name: "切换 时间戳转换" }));
    expect(screen.getByLabelText("时间戳")).toHaveValue("1700000001");
  });

  it("keeps the generated UUID batch and format when switching between tools", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "UUID 生成" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "数量" }), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "大写字母" }));
    const batch = screen.getByRole("region", { name: "UUID 生成" }).querySelector("pre")!.textContent;
    fireEvent.click(screen.getByRole("button", { name: "切换 随机数生成" }));
    fireEvent.click(screen.getByRole("button", { name: "切换 UUID 生成" }));
    expect(screen.getByRole("spinbutton", { name: "数量" })).toHaveValue(3);
    expect(screen.getByRole("checkbox", { name: "大写字母" })).toBeChecked();
    expect(screen.getByRole("region", { name: "UUID 生成" }).querySelector("pre")!.textContent).toBe(batch);
  });

  it("places UUID right after random in both lists and opens it from a GUID search", async () => {
    const user = userEvent.setup();
    render(<App />);
    for (const prefix of ["", "切换 "]) {
      const random = screen.getByRole("button", { name: prefix + "随机数生成" });
      expect(random.nextElementSibling).toHaveAccessibleName(prefix + "UUID 生成");
    }
    await user.type(screen.getByPlaceholderText("搜索工具..."), "GUID");
    await user.click(screen.getByRole("button", { name: "UUID 生成" }));
    expect(screen.getByRole("region", { name: "UUID 生成" })).toBeInTheDocument();
  });

  it("renders home and filters tools by search", async () => {
    render(<App />);
    expect(screen.getByText("DevBox")).toBeInTheDocument();
    expect(screen.getByText("v" + version)).toBeInTheDocument();
    expect(screen.queryByRole("banner", { name: "窗口标题栏" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "JSON 格式化" })).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("搜索工具..."), "base64");

    expect(screen.getByRole("button", { name: "Base64 编解码" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "时间戳转换" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("搜索工具..."), { target: { value: "no-such-tool" } });
    expect(screen.getByRole("status")).toHaveTextContent("未找到匹配的工具");
  });

  it("can navigate with a malformed legacy recent list and unavailable storage", async () => {
    localStorage.setItem("devbox:recent-tools", "null");
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "UUID 生成" }));
    expect(screen.getByRole("region", { name: "UUID 生成" })).toBeInTheDocument();
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    try {
      fireEvent.click(screen.getByRole("button", { name: "设置" }));
      await screen.findByLabelText("当前快捷键");
      fireEvent.change(screen.getByLabelText("主题"), { target: { value: "dark" } });
      expect(document.documentElement.dataset.theme).toBe("dark");
      expect(screen.getByRole("alert")).toHaveTextContent("主题");
    } finally {
      read.mockRestore();
      write.mockRestore();
    }
  });

  it("opens recognized selections once and never replays a cleared input", async () => {
    render(<App />);
    function select(text: string) {
      act(() => shortcutSelectionListener?.({ payload: { ok: true, text, restoredClipboard: true } }));
    }
    select('{"secret":1}');
    fireEvent.change(await screen.findByLabelText("JSON 输入"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "首页" }));
    fireEvent.click(screen.getByRole("button", { name: "JSON 格式化" }));
    expect(await screen.findByLabelText("JSON 输入")).toHaveValue("");
    select("1700000000");
    expect(screen.getByLabelText("时间戳")).toHaveValue("1700000000");
    select("?x=1&y=2");
    expect(screen.getByRole("table")).toHaveTextContent("x1y2");
    const token = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature";
    select(token);
    expect(screen.getByRole("textbox")).toHaveValue(token);
    expect(JSON.stringify(localStorage)).not.toContain(token);
    select("中".repeat(22000));
    expect(screen.getByRole("alert")).toHaveTextContent("64 KiB");
    expect(screen.getByPlaceholderText("搜索工具...")).toBeInTheDocument();
  });

  it("keeps the sidebar tool tabs resident and switches to an existing tool view", async () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "切换 JSON 格式化" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "切换 图片 EXIF 信息" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /关闭/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "JSON 格式化" }));
    expect(await screen.findByRole("region", { name: "JSON 格式化工具" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "格式化" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "压缩" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "切换 JSON 格式化" })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "首页" }));
    await userEvent.click(screen.getByRole("button", { name: "JSON 格式化" }));

    expect(screen.getAllByRole("button", { name: "切换 JSON 格式化" })).toHaveLength(1);
  });

  it("opens codec editors in the browser without starting the desktop shortcut listener", async () => {
    vi.mocked(isTauri).mockReturnValueOnce(false);
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Base64 编解码" }));
    expect(shortcutSelectionListener).toBeUndefined();
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("opens JSON formatting with formatted text from the global shortcut selection", async () => {
    render(<App />);

    await waitFor(() => expect(shortcutSelectionListener).toBeTypeOf("function"));
    act(() => {
      shortcutSelectionListener?.({
        payload: {
          ok: true,
          text: '{"name":"DevBox","items":[1,2]}',
          restoredClipboard: true
        }
      });
    });

    expect(await screen.findByRole("region", { name: "JSON 格式化工具" })).toBeInTheDocument();
    expect(screen.getByLabelText("JSON 输入")).toHaveValue(
      '{\n  "name": "DevBox",\n  "items": [\n    1,\n    2\n  ]\n}'
    );
    expect(screen.getByRole("button", { name: "全部折叠" })).toBeEnabled();
  });

  it("applies the system theme when storage is blocked at startup", () => {
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    try {
      render(<App />);
      expect(document.documentElement).not.toHaveAttribute("data-theme");
      expect(screen.getByPlaceholderText("搜索工具...")).toBeVisible();
    } finally {
      read.mockRestore();
    }
  });

  it("lets the hash editor recover from an incomplete Unicode character", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "哈希计算" }));
    const editor = await screen.findByLabelText("待计算文本");
    fireEvent.change(editor, { target: { value: "\ud800" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Unicode");
    fireEvent.change(editor, { target: { value: "devbox" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("fa5bd82b85b7050938e5d32966e4e99f")).toBeVisible();
  });

  it("reimports the same selected JSON after the editor content has changed", async () => {
    const selectedJson = '{"name":"DevBox"}';
    render(<App />);

    await waitFor(() => expect(shortcutSelectionListener).toBeTypeOf("function"));
    act(() => {
      shortcutSelectionListener?.({
        payload: { ok: true, text: selectedJson, restoredClipboard: true }
      });
    });

    const editor = await screen.findByLabelText("JSON 输入");
    fireEvent.change(editor, { target: { value: '{"changed":true}' } });
    expect(editor).toHaveValue('{"changed":true}');

    act(() => {
      shortcutSelectionListener?.({
        payload: { ok: true, text: selectedJson, restoredClipboard: true }
      });
    });

    expect(screen.getByLabelText("JSON 输入")).toHaveValue(
      '{\n  "name": "DevBox"\n}'
    );
  });

  it("prefills a selected IP address without querying any provider", async () => {
    render(<App />);
    await waitFor(() => expect(shortcutSelectionListener).toBeTypeOf("function"));
    act(() => {
      shortcutSelectionListener?.({ payload: { ok: true, text: " 223.5.5.5 ", restoredClipboard: true } });
    });
    expect(screen.getByRole("textbox", { name: "IP 地址" })).toHaveValue("223.5.5.5");
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("prefills network tools without sending and keeps the HTTP draft only in memory", async () => {
    render(<App />);
    await waitFor(() => expect(shortcutSelectionListener).toBeTypeOf("function"));
    function select(text: string) {
      act(() => shortcutSelectionListener?.({ payload: { ok: true, text, restoredClipboard: true } }));
    }
    select("https://example.test/api?q=private");
    expect(screen.getByLabelText("参数值 1")).toHaveValue("private");
    await userEvent.type(screen.getByLabelText("参数值 1"), "123");
    select("localhost:8080");
    expect(screen.getByLabelText("主机")).toHaveValue("localhost");
    expect(screen.getByLabelText("端口")).toHaveValue("8080");
    await userEvent.click(screen.getByRole("button", { name: "切换 HTTP 请求" }));
    expect(screen.getByLabelText("请求地址")).toHaveValue("https://example.test/api?q=private123");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(JSON.stringify(localStorage)).not.toContain("private");
  });

  it("returns home silently when the shortcut finds no selected text", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "JSON 格式化" }));
    expect(await screen.findByRole("region", { name: "JSON 格式化工具" })).toBeInTheDocument();

    act(() => {
      shortcutSelectionListener?.({
        payload: { ok: false, reason: "empty_selection", restoredClipboard: true }
      });
    });

    expect(screen.getByPlaceholderText("搜索工具...")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains how to enable selection copying when macOS denies permission", async () => {
    render(<App />);

    await waitFor(() => expect(shortcutSelectionListener).toBeTypeOf("function"));
    act(() => {
      shortcutSelectionListener?.({
        payload: {
          ok: false,
          reason: "permission_denied",
          restoredClipboard: true
        }
      });
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "请在系统设置的“隐私与安全性 → 辅助功能”中允许 DevBox"
    );
  });

  it("warns when selected JSON opens but the clipboard could not be restored", async () => {
    render(<App />);

    await waitFor(() => expect(shortcutSelectionListener).toBeTypeOf("function"));
    act(() => {
      shortcutSelectionListener?.({
        payload: {
          ok: true,
          text: '{"name":"DevBox"}',
          restoredClipboard: false
        }
      });
    });

    expect(await screen.findByRole("region", { name: "JSON 格式化工具" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("未能恢复原剪贴板内容");
  });

  it("does not expose sidebar collapse controls", () => {
    render(<App />);
    expect(screen.queryByLabelText("折叠侧边栏")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("展开侧边栏")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "首页" })).toBeInTheDocument();
  });

  it("opens shortcut preferences from the tray", async () => {
    render(<App />);
    act(() => openSettingsListener?.());
    expect(await screen.findByLabelText("当前快捷键")).toHaveTextContent("OptionD");
    expect(screen.getByLabelText("主题")).toBeInTheDocument();
    expect(screen.queryByText(/取色历史/)).not.toBeInTheDocument();
  });

  it("persists the selected theme and applies it on next launch", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    await user.click(screen.getByRole("button", { name: "设置" }));
    const themeSelect = screen.getByLabelText("主题");

    expect(themeSelect).toHaveValue("system");
    expect(screen.getByRole("option", { name: "跟随系统" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "浅色模式" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "深色模式" })).toBeInTheDocument();

    await user.selectOptions(themeSelect, "dark");

    expect(themeSelect).toHaveValue("dark");
    expect(localStorage.getItem("devbox:theme")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    unmount();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "设置" }));
    expect(screen.getByLabelText("主题")).toHaveValue("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("removes the explicit theme when following the system theme", async () => {
    const user = userEvent.setup();
    localStorage.setItem("devbox:theme", "light");
    render(<App />);

    await user.click(screen.getByRole("button", { name: "设置" }));
    expect(document.documentElement.dataset.theme).toBe("light");

    await user.selectOptions(screen.getByLabelText("主题"), "system");

    expect(localStorage.getItem("devbox:theme")).toBe("system");
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });
});
