import { tryConvert } from "../../shared/convert";
import { useMemo, useState } from "react";
import { ErrorText, OutputBlock, ToolPanel } from "../../shared/ui/ToolPanel";
import type { ToolViewProps } from "../types";
import { decodeJwt } from "./logic";

export default function JwtTool({ initialInput }: ToolViewProps) {
  const [input, setInput] = useState(String(initialInput ?? ""));
  const { value, error } = useMemo(() => tryConvert(
    () => input.trim() ? JSON.stringify(decodeJwt(input), null, 2) : "", "JWT 解码失败"
  ), [input]);

  return (
    <ToolPanel title="JWT 解码" description="解码 header、payload 和 signature，不做验签。">
      <textarea aria-label="JWT" spellCheck={false} autoCapitalize="off" autoCorrect="off" value={input} onChange={(event) => setInput(event.target.value)} placeholder="header.payload.signature" />
      <p className="privacy-note">仅在本机解码，未验证签名。</p>
      <ErrorText error={error} />
      <OutputBlock value={value ?? ""} />
    </ToolPanel>
  );
}
