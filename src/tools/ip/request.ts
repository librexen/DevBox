import { invoke, isTauri } from "@tauri-apps/api/core";
import { readDetails, type Provider } from "./logic";

async function browserLookup(provider: Provider, ip: string | null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch("/__devbox/ip", {
      method: "POST",
      headers: { "X-Provider": provider, "X-Target": ip ?? "self" },
      signal: controller.signal,
      redirect: "error",
      credentials: "omit"
    });
    if (response.status === 413) throw new Error("查询服务返回的数据过大");
    if (response.status === 429) throw new Error("已达到查询频率限制，请稍后重试");
    if (response.status === 504) throw new Error("查询超时，请稍后重试");
    if (!response.ok) throw new Error(`查询服务返回 HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    if (controller.signal.aborted) throw new Error("查询超时，请稍后重试");
    if (error instanceof TypeError) throw new Error("浏览器无法连接查询服务，请检查网络或使用桌面版");
    if (error instanceof SyntaxError) throw new Error("查询服务返回的数据格式异常");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookup(provider: Provider, ip: string | null) {
  const response = isTauri()
    ? await invoke("lookup_ip", { provider, ip })
    : await browserLookup(provider, ip);
  return readDetails(provider, response, ip);
}
