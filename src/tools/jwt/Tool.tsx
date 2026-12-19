import { useMemo, useState } from "react";
import { ErrorText, OutputBlock, ToolPanel } from "../../shared/ui/ToolPanel";
import type { ToolViewProps } from "../types";
import { decodeJwt } from "./logic";

export default function JwtTool({ initialInput }: ToolViewProps) {
  const [input, setInput] = useState(String(initialInput ?? ""));
  const result = useMemo(() => {
    if (!input.trim()) return { output: "", error: "" };
    try {
      const decoded = decodeJwt(input);
      return { output: JSON.stringify(decoded, null, 2), error: "" };
    } catch (error) {
      return { output: "", error: error instanceof Error ? error.message : "JWT 解码失败" };
    }
  }, [input]);

  return (
    <ToolPanel title="JWT 解码" description="解码 header、payload 和 signature，不做验签。">
      <textarea aria-label="JWT" spellCheck={false} autoCapitalize="off" autoCorrect="off" value={input} onChange={(event) => setInput(event.target.value)} placeholder="header.payload.signature" />
      <p className="privacy-note">仅在本机解码，未验证签名。</p>
      <ErrorText error={result.error} />
      <OutputBlock value={result.output} />
    </ToolPanel>
  );
}
