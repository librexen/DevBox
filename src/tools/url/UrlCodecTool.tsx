import { CodecPanel } from "../../shared/ui/CodecPanel";
import type { ToolViewProps } from "../types";
import { decodeUrlComponent, encodeUrlComponent } from "./logic";

export default function UrlCodecTool({ initialInput }: ToolViewProps) {
  return (
    <CodecPanel
      initialInput={initialInput}
      encodedLabel="URL 编码"
      encode={encodeUrlComponent}
      decode={decodeUrlComponent}
      decodeError="URL 编码不完整或无效，请检查 % 后的十六进制数字和 UTF-8 字节。"
    />
  );
}
