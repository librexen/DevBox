import { CodecPanel, type CodecOptions } from "../shared/ui/CodecPanel";
import { decodeBase64, encodeBase64 } from "./base64/logic";
import { decodeHtmlEntities, encodeHtmlEntities } from "./html-entity/logic";
import type { ToolViewProps } from "./types";
import { decodeUnicodeEscapes, encodeUnicodeEscapes } from "./unicode/logic";
import { decodeUrlComponent, encodeUrlComponent } from "./url/logic";

function codecTool(options: CodecOptions) {
  return function CodecTool({ initialInput }: ToolViewProps) {
    return <CodecPanel {...options} initialInput={initialInput} />;
  };
}

export const Base64Tool = codecTool({
  encodedLabel: "Base64 编码", encode: encodeBase64, decode: decodeBase64,
  decodeError: "请输入有效的 Base64 编码，解码结果应为 UTF-8 文本。"
});

export const UrlCodecTool = codecTool({
  encodedLabel: "URL 编码", encode: encodeUrlComponent, decode: decodeUrlComponent,
  decodeError: "URL 编码不完整或无效，请检查 % 后的十六进制数字和 UTF-8 字节。"
});

export const UnicodeTool = codecTool({
  encodedLabel: "Unicode 转义", encode: encodeUnicodeEscapes, decode: decodeUnicodeEscapes,
  decodeError: "无法还原 Unicode 转义。"
});

export const HtmlEntityTool = codecTool({
  encodedLabel: "HTML 实体", encode: encodeHtmlEntities, decode: decodeHtmlEntities,
  decodeError: "无法解码 HTML 实体。"
});
