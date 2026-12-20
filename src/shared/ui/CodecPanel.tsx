import { useId, useState } from "react";

type Side = "plain" | "encoded";

export interface CodecOptions {
  encodedLabel: string;
  encode: (text: string) => string;
  decode: (text: string) => string;
  decodeError: string;
}

export function CodecPanel({ initialInput, encodedLabel, encode, decode, decodeError }: CodecOptions & { initialInput?: unknown }) {
  const errorId = useId();

  // Only convert from the last edited side. Re-encoding the other side would
  // rewrite valid variants such as %2f, unpadded Base64 or numeric entities.
  const [input, setInput] = useState<{ side: Side; text: string }>(() => ({
    side: "encoded",
    text: String(initialInput ?? "")
  }));

  let output = "";
  let error = "";
  try {
    output = input.side === "plain" ? encode(input.text) : decode(input.text);
  } catch {
    error = input.side === "plain" ? "无法编码，请检查原文中的字符。" : decodeError;
  }

  function field(side: Side, label: string, placeholder: string) {
    const editing = input.side === side;
    const invalid = editing && Boolean(error);
    return (
      <label className="codec-field">
        <span>{label}</span>
        <textarea
          value={editing ? input.text : output}
          onChange={(event) => setInput({ side, text: event.currentTarget.value })}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
        />
      </label>
    );
  }

  return (
    <section className="codec-panel">
      {field("plain", "原文", "输入原文，自动编码")}
      {field("encoded", encodedLabel, "输入编码文本，自动解码")}
      {error && <div id={errorId} role="alert" className="error-text">{error}</div>}
    </section>
  );
}
