import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import IpTool from "../../../src/tools/ip/Tool";
import { parseAddress, readDetails } from "../../../src/tools/ip/logic";
import { lookup } from "../../../src/tools/ip/request";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: vi.fn(() => true), invoke: vi.fn() }));
const ip = "223.5.5.5";
const who = { ip, success: true, city: "杭州", connection: { asn: 45102, isp: "Aliyun" }, longitude: 120.1, latitude: 0 };
const ip9 = { ret: 200, data: { ip, prov: "浙江", city: "杭州", isp: "阿里云" } };
const mir6 = { code: 200, data: { ip, province: "浙江省", city: "杭州市", idc: "阿里云DNS", myip: "8.8.4.4" } };
const checkbox = (name: string) => screen.getByRole("checkbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const tab = (name: string) => screen.getByRole("tab", { name });

afterEach(() => {
  vi.mocked(invoke).mockReset();
  vi.unstubAllGlobals();
});

describe("IP address queries", () => {
  it("links each option to its provider without sending the input or toggling the checkbox", async () => {
    const user = userEvent.setup();
    vi.mocked(invoke).mockResolvedValue(undefined);
    render(<IpTool initialInput={ip} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.getAllByRole("link")).toHaveLength(3);
    for (const [id, name, url] of [
      ["ipwhois", "IPWhois", "https://ipwhois.io/"],
      ["ip9", "IP9", "https://www.ip9.com.cn/"],
      ["mir6", "米人 API", "https://api.mir6.com/"]
    ]) {
      const link = screen.getByRole("link", { name: name + " 官网" });
      expect(link).toHaveAttribute("href", url);
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      await user.click(link);
      expect(invoke).toHaveBeenLastCalledWith("open_ip_provider", { provider: id });
      expect(checkbox(name)).toHaveProperty("checked", id === "ipwhois");
    }
    expect(invoke).toHaveBeenCalledTimes(3);
  });

  it("only contacts selected services on submit and handles out-of-order results independently", async () => {
    const user = userEvent.setup();
    let finish!: (data: unknown) => void;
    vi.mocked(invoke).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockRejectedValueOnce("查询超时").mockResolvedValueOnce(mir6)
      .mockResolvedValueOnce(ip9);
    render(<IpTool initialInput={ip} />);
    expect(checkbox("IPWhois")).toBeChecked();
    for (const name of ["IP9", "米人 API"]) {
      expect(checkbox(name)).not.toBeChecked();
      await user.click(checkbox(name));
    }
    expect(invoke).not.toHaveBeenCalled();
    await user.click(button("查询"));
    expect(invoke).toHaveBeenCalledTimes(3);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByText(/正在查询/)).toBeInTheDocument();
    await user.click(tab("米人 API"));
    expect(screen.getByText("阿里云DNS")).toBeVisible();
    expect(screen.queryByText("8.8.4.4")).toBeNull();
    await user.keyboard("{ArrowRight}");
    expect(tab("IPWhois")).toHaveFocus();
    await user.click(tab("IP9"));
    expect(screen.getByRole("alert")).toHaveTextContent("查询超时");
    await user.click(button("重试"));
    expect(invoke).toHaveBeenCalledTimes(4);
    expect(invoke).toHaveBeenLastCalledWith("lookup_ip", { provider: "ip9", ip });
    expect(screen.getByText("阿里云")).toBeVisible();
    await act(async () => finish(who));
    expect(tab("IP9")).toHaveAttribute("aria-selected", "true");
    await user.click(tab("IPWhois"));
    expect(screen.getByText("AS45102")).toBeVisible();
    expect(screen.getByText("120.1, 0")).toBeVisible();
  });

  it("keeps query results available if opening a provider website fails", async () => {
    const user = userEvent.setup();
    vi.mocked(invoke).mockResolvedValueOnce(who).mockRejectedValueOnce("unavailable");
    render(<IpTool initialInput={ip} />);
    await user.click(button("查询"));
    expect(await screen.findByText("杭州")).toBeVisible();
    await user.click(screen.getByRole("link", { name: "IPWhois 官网" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("无法打开浏览器");
    expect(screen.getByText("杭州")).toBeVisible();
  });

  it("does not send private, special, invalid addresses or a query with no services", async () => {
    const user = userEvent.setup();
    render(<IpTool />);
    for (const value of ["10.1.2.3", "::ffff:192.168.2.3", "127.0.0.2", "::1", "fe80::1", "fd00::1", "2001:db8::1", "224.0.0.1"]) {
      fireEvent.change(screen.getByRole("textbox"), { target: { value } });
      await user.click(button("查询"));
      expect(screen.getByRole("status")).toHaveTextContent("无需联网");
    }
    for (const value of ["", "127.1", "1.2.3.999", "8.8.8.8?q=1", "example.org", "::::", "fe80::1%eth0"]) {
      expect(parseAddress(value)).toBeNull();
    }
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "invalid" } });
    await user.click(button("查询"));
    expect(screen.getByRole("status")).toHaveTextContent("请输入有效");
    await user.click(checkbox("IPWhois"));
    await user.click(button("查询我的公网 IP"));
    expect(screen.getByRole("status")).toHaveTextContent("至少勾选");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("queries the selected public IP endpoint independently of the input", async () => {
    const user = userEvent.setup();
    render(<IpTool initialInput="10.0.0.1" />);
    await user.click(checkbox("IPWhois"));
    await user.click(checkbox("IP9"));
    vi.mocked(invoke).mockResolvedValueOnce(ip9);
    await user.click(button("查询我的公网 IP"));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("lookup_ip", { provider: "ip9", ip: null });
    expect(screen.getByText("我的公网 IP")).toBeVisible();
    expect(screen.getByText(ip)).toBeVisible();
    expect(screen.getAllByRole("tab")).toHaveLength(1);
  });

  it("ignores late results after a new IPv6 lookup", async () => {
    const user = userEvent.setup();
    let finish!: (data: unknown) => void;
    const ipv6 = "2606:4700:4700::1111";
    vi.mocked(invoke).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ ...who, ip: ipv6 });
    render(<IpTool initialInput={ip} />);
    await user.click(button("查询"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: ipv6 } });
    await user.click(button("查询"));
    expect(await screen.findByText("IPv6")).toBeVisible();
    await act(async () => finish(who));
    expect(screen.getByText(ipv6)).toBeVisible();
    expect(screen.queryByText(ip)).toBeNull();
  });

  it("rejects provider errors and mismatched or malformed responses", () => {
    expect(() => readDetails("ipwhois", { success: false, message: "invalid" }, ip)).toThrow("invalid");
    expect(() => readDetails("ip9", { ret: 200 }, ip)).toThrow();
    expect(() => readDetails("ipwhois", who, "8.8.8.8")).toThrow();
  });

  it("handles rate limits and timeouts in the browser preview", async () => {
    vi.mocked(isTauri).mockReturnValueOnce(false).mockReturnValueOnce(false).mockReturnValueOnce(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ status: 413 }).mockResolvedValueOnce({ status: 429 })
      .mockImplementationOnce((_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("aborted")));
      })));
    await expect(lookup("ip9", null)).rejects.toThrow("数据过大");
    await expect(lookup("mir6", null)).rejects.toThrow("频率限制");
    vi.useFakeTimers();
    try {
      const timeout = expect(lookup("ipwhois", ip)).rejects.toThrow("超时");
      await vi.advanceTimersByTimeAsync(5000);
      await timeout;
    } finally {
      vi.useRealTimers();
    }
  });
});
