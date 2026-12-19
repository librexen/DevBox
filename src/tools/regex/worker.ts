import { testRegex, type RegexResponse } from "./logic";

self.onmessage = ({ data }: MessageEvent<{ pattern: string; flags: string; text: string }>) => {
  let response: RegexResponse;
  try {
    response = { value: testRegex(data.pattern, data.flags, data.text) };
  } catch (error) {
    response = { error: error instanceof Error ? error.message : "正则执行失败" };
  }
  self.postMessage(response);
};
