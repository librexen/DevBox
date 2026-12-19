// @vitest-environment node
import { expect, it, vi } from "vitest";
import { readPreviewBody } from "../../../tools/ip-preview";

it("accepts exactly 64 KiB and cancels oversized IP responses across chunks", async () => {
  const limit = 64 * 1024;
  const data = new Uint8Array(limit);
  expect(await readPreviewBody(new Response(data))).toHaveLength(limit);
  const cancel = vi.fn();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(data);
      controller.enqueue(new Uint8Array(1));
    },
    cancel
  });
  expect(await readPreviewBody(new Response(stream))).toBeNull();
  expect(cancel).toHaveBeenCalledOnce();
});
