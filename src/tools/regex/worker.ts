import { tryConvert } from "../../shared/convert";
import { testRegex } from "./logic";

self.onmessage = ({ data }: MessageEvent<{ pattern: string; flags: string; text: string }>) => {
  const { pattern, flags, text } = data;
  self.postMessage(tryConvert(() => testRegex(pattern, flags, text), "正则执行失败"));
};
