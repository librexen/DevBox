import { CodecPanel } from "../../shared/ui/CodecPanel";
import type { ToolViewProps } from "../types";
import { decodeUnicodeEscapes, encodeUnicodeEscapes } from "./logic";

export default function UnicodeTool({ initialInput }: ToolViewProps) {
  return (
    <CodecPanel
      initialInput={initialInput}
      encodedLabel="Unicode 转义"
      encode={encodeUnicodeEscapes}
      decode={decodeUnicodeEscapes}
      decodeError="无法还原 Unicode 转义。"
    />
  );
}
