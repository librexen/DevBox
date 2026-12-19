import { CodecPanel } from "../../shared/ui/CodecPanel";
import type { ToolViewProps } from "../types";
import { decodeHtmlEntities, encodeHtmlEntities } from "./logic";

export default function HtmlEntityTool({ initialInput }: ToolViewProps) {
  return (
    <CodecPanel
      initialInput={initialInput}
      encodedLabel="HTML 实体"
      encode={encodeHtmlEntities}
      decode={decodeHtmlEntities}
      decodeError="无法解码 HTML 实体。"
    />
  );
}
