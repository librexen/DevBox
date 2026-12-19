import { CodecPanel } from "../../shared/ui/CodecPanel";
import type { ToolViewProps } from "../types";
import { decodeBase64, encodeBase64 } from "./logic";

export default function Base64Tool({ initialInput }: ToolViewProps) {
  return (
    <CodecPanel
      initialInput={initialInput}
      encodedLabel="Base64 编码"
      encode={encodeBase64}
      decode={decodeBase64}
      decodeError="请输入有效的 Base64 编码，解码结果应为 UTF-8 文本。"
    />
  );
}
