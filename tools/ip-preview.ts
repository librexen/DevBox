import type { Connect, Plugin } from "vite";
import { parseAddress, providerIds } from "../src/tools/ip/logic";
import providers from "../src/tools/ip/providers.json";

// Match the desktop command's limit, including for chunked responses.
export async function readPreviewBody(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks, length);
    length += value.byteLength;
    if (length > 64 * 1024) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

// The desktop app uses the Rust command. Some providers reject cross-origin browser requests.
function install({ middlewares }: { middlewares: Connect.Server }) {
  middlewares.use("/__devbox/ip", async (req, res) => {
    if (req.method !== "POST" || req.headers["sec-fetch-site"] !== "same-origin") {
      res.writeHead(403).end();
      return;
    }
    const provider = providerIds.find(id => id === req.headers["x-provider"]);
    const target = req.headers["x-target"];
    const address = typeof target === "string" ? parseAddress(target) : null;
    if (!provider || (target !== "self" && (!address || address.local))) {
      res.writeHead(400).end();
      return;
    }
    const config = providers[provider];
    const url = address ? config.lookup.replace("{ip}", address.ip) : config.self;
    const signal = AbortSignal.timeout(5000);
    try {
      const response = await fetch(url, { signal, redirect: "error" });
      if (!response.ok) {
        res.writeHead(response.status).end();
        return;
      }
      const data = await readPreviewBody(response);
      if (!data) {
        res.writeHead(413).end();
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(data);
    } catch {
      res.writeHead(signal.aborted ? 504 : 502).end();
    }
  });
}

export const ipPreview: Plugin = {
  name: "devbox-ip-preview",
  configureServer: install,
  configurePreviewServer: install
};
