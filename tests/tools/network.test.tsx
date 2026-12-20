import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HttpTool from "../../src/tools/http/Tool";
import TcpTool from "../../src/tools/tcp/Tool";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), isTauri: () => true }));

beforeEach(() => { vi.resetAllMocks(); });

describe("HTTP 请求", () => {
  it("imports cURL with no network activity, sends edits, and renders a non-2xx response as text", async () => {
    const user = userEvent.setup();
    render(<HttpTool />);
    await user.click(screen.getByRole("button", { name: "cURL" }));
    fireEvent.change(screen.getByLabelText("cURL 命令"), {
      target: { value: "curl 'http://localhost/api?q=hello' --json '{\"name\":\"foo\"}'" }
    });
    await user.click(screen.getByRole("button", { name: "导入请求" }));
    expect(screen.getByLabelText("请求方法")).toHaveValue("POST");
    expect(screen.getByLabelText("请求体内容")).toHaveValue('{"name":"foo"}');
    await user.click(screen.getByRole("button", { name: /^参数/ }));
    await user.type(screen.getByLabelText("参数值 1"), " world");
    expect(screen.getByLabelText("请求地址")).toHaveValue("http://localhost/api?q=hello+world");
    expect(invoke).not.toHaveBeenCalled();
    vi.mocked(invoke).mockResolvedValueOnce({
      status: 404, reason: "Not Found", elapsedMs: 7, headers: [["x-info", "one"], ["x-info", "two"]],
      bytes: 12, truncated: false, body: "<h1>bad</h1>"
    });
    await user.click(screen.getByRole("button", { name: "发送" }));
    expect(invoke).toHaveBeenCalledWith("send_http_request", {
      request: { url: "http://localhost/api?q=hello+world", method: "POST", timeoutMs: 10000,
        body: '{"name":"foo"}', headers: [["Content-Type", "application/json"], ["Accept", "application/json"]] }
    });
    expect(await screen.findByText("404 Not Found")).toBeInTheDocument();
    expect(screen.getByText("<h1>bad</h1>")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "复制" }));
    expect(invoke).toHaveBeenLastCalledWith("plugin:clipboard-manager|write_text", { text: "<h1>bad</h1>" });
    expect(screen.getByRole("button", { name: "已复制" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "响应头" }));
    expect(screen.getByRole("button", { name: "复制" })).toBeInTheDocument();
    expect(screen.getByText(/x-info: one x-info: two/)).toBeInTheDocument();
  });

  it("blocks invalid input and clears old failures on edit", async () => {
    const user = userEvent.setup();
    render(<HttpTool initialInput="file:///abc" />);
    await user.click(screen.getByRole("button", { name: "发送" }));
    expect(screen.getByRole("alert")).toHaveTextContent("http");
    expect(invoke).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText("请求地址"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("TCP 调试", () => {
  it("keeps every digit when typing host:port and submitting with Enter", async () => {
    const user = userEvent.setup();
    render(<TcpTool />);
    vi.mocked(invoke).mockResolvedValueOnce({ elapsedMs: 0, error: null, peer: "127.0.0.1:8080" });
    await user.type(screen.getByLabelText("主机"), "localhost:8080{Enter}");
    expect(invoke).toHaveBeenCalledWith("check_tcp", { host: "localhost", port: 8080, timeoutMs: 3000 });
    expect(await screen.findByText("< 1 ms")).toBeInTheDocument();
  });

  it("waits for an explicit check, reports errors and supports retry", async () => {
    const user = userEvent.setup();
    render(<TcpTool initialInput="[::1]:443" />);
    expect(screen.getByLabelText("主机")).toHaveValue("::1");
    expect(invoke).not.toHaveBeenCalled();
    vi.mocked(invoke).mockResolvedValueOnce({ elapsedMs: 14, error: "连接被拒绝", peer: null });
    await user.click(screen.getByRole("button", { name: "检测连接" }));
    expect(invoke).toHaveBeenCalledWith("check_tcp", { host: "::1", port: 443, timeoutMs: 3000 });
    expect(await screen.findByText("连接被拒绝")).toBeInTheDocument();
    expect(screen.getByText("14 ms")).toBeInTheDocument();
    vi.mocked(invoke).mockResolvedValueOnce({ elapsedMs: 5, error: null, peer: "[::1]:443" });
    await user.click(screen.getByRole("button", { name: "重新检测" }));
    expect(await screen.findByText("连接成功")).toBeInTheDocument();
    expect(screen.queryByText("连接被拒绝")).not.toBeInTheDocument();
  });
});
