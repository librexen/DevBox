import type { Diagnostic } from "@codemirror/lint";
import { embeddedJson } from "./embedded";

type Frame = {
  open: "{" | "[";
  from: number;
  expect: "key" | "colon" | "value" | "comma";
};

interface Embedded {
  from: number;
  to: number;
  text: string;
}

const literal = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/;
const separator = /[\s,:[\]{}"]/;

// A missing quote can make a normal lexer consume the next property name.
// Recover at a likely delimiter only when the closing quote is implausible.
function stringEnd(input: string, start: number, key: boolean) {
  let end = start + 1;
  while (end < input.length && !/["\r\n]/.test(input[end])) {
    if (input[end] === "\\" && end + 1 < input.length && !/[\r\n]/.test(input[end + 1])) end++;
    end++;
  }
  const closed = input[end] === '"';
  if (closed && (end + 1 === input.length || separator.test(input[end + 1]))) {
    return { to: end + 1, closed };
  }

  const part = input.slice(start + 1, end);
  if (key && part.includes(":")) return { to: start + 1 + part.indexOf(":"), closed: false };
  // Allow for closing delimiters between the missing quote and the next key.
  let stop = end;
  for (let k = end - 1; k > start && /[,\s[\]{}]/.test(input[k]); k--) {
    if (/[,\]}]/.test(input[k])) stop = k;
  }
  if (stop < end) return { to: stop, closed: false };
  return { to: closed ? end + 1 : end, closed };
}

// A repaired value can locate the end of a malformed log field for linting
// and formatting, but must never be used as an embedded preview.
function overescapedEnd(input: string, from: number) {
  const end = /[\]}]\s*"(?=\s*[,}\]]|\s*$)/g;
  end.lastIndex = from + 1;
  if (!end.exec(input)) return;
  const raw = input.slice(from, end.lastIndex);
  if (embeddedJson(raw.replace(/\\\\/g, "\\"))) return end.lastIndex;
}

// One pass over the original offsets drives both lint and layout. Recovery
// changes only the parser's expectations, never inserts or drops tokens.
export function analyzeJson(input: string, layout?: "pretty" | "compact") {
  const diagnostics: Diagnostic[] = [];
  const embedded: Embedded[] = [];
  const folds = new Map<number, number>();
  const stack: Frame[] = [];
  const pieces: string[] = [];
  const quoted = /"(?:[^"\\\r\n]|\\.)*"/.source;
  const scalar = "(?:" + quoted + "|[-+\\w.]+)\\s*";
  const property = new RegExp(quoted + "\\s*:", "y");
  const member = property.source + "\\s*" + scalar;
  const objectInArray = new RegExp("(?:" + member + ",\\s*)*" + member + "}\\s*\\]", "y");
  const arrayItems = new RegExp("(?:" + scalar + ",\\s*)+(?:" + scalar + "\\]|[\\[{])", "y");
  // Bound lookahead on pasted prose, where every word could start a string.
  const missingQuote = /[^"[\]{},:\r\n]{1,256}"(?=\s*[,:\]}]|\s*$)/y;
  let maxDepth = 0;
  let i = 0;
  let last = -1;

  function error(from: number, message: string, to = from + 1) {
    diagnostics.push({ from, to, message, severity: "error" });
  }

  function write(from: number, before: "" | " " | "\n" = "") {
    if (layout) {
      if (before === "\n" && layout === "pretty") {
        pieces.push("\n", "  ".repeat(Math.min(stack.length, 128)));
      } else if (layout === "pretty" && before) {
        pieces.push(before);
      }
      pieces.push(input.slice(from, i));
    }
    last = i - 1;
  }

  function missingClose(frame: Frame) {
    if (frame.from < 0) return;
    error(frame.from, frame.open === "{" ? "对象缺少结束括号 }" : "数组缺少结束括号 ]");
  }

  function checkIncomplete(frame: Frame) {
    if (frame.expect === "colon") error(last, "属性名后缺少冒号和属性值");
    if (frame.expect === "value" && frame.open === "{") error(last, "冒号后缺少属性值");
  }

  while (i < input.length) {
    const from = i;
    const ch = input[i++];
    if (/[ \t\r\n]/.test(ch)) continue;
    let frame = stack.at(-1);

    if (ch === "}" || ch === "]") {
      const open = ch === "}" ? "{" : "[";
      if (frame && frame.open !== open && stack.at(-2)?.open === open) {
        missingClose(stack.pop()!);
        frame = stack.at(-1);
      }
      if (!frame) {
        error(from, "多余的结束括号 " + ch);
        write(from);
        continue;
      }
      checkIncomplete(frame);
      if (input[last] === ",") error(last, "结束括号前不能有逗号");
      if (frame.open !== open) {
        error(from, "括号不匹配，应为 " + (frame.open === "{" ? "}" : "]"));
      }
      stack.pop();
      if (frame.from >= 0 && frame.from !== last) folds.set(frame.from, from);
      write(from, frame.from === last ? "" : "\n");
      continue;
    }

    if (ch === ",") {
      // A property after array items usually belongs to the enclosing object.
      if (frame?.open === "[" && stack.at(-2)?.open === "{") {
        let next = i;
        while (next < input.length && /\s/.test(input[next])) next++;
        property.lastIndex = objectInArray.lastIndex = next;
        if (property.test(input) && !objectInArray.test(input)) {
          missingClose(stack.pop()!);
          frame = stack.at(-1);
        }
      }
      if (!frame) error(from, "多余的逗号");
      else {
        if (frame.expect !== "comma") error(from, "逗号前缺少完整的属性或值");
        frame.expect = frame.open === "{" ? "key" : "value";
      }
      write(from);
      continue;
    }
    if (ch === ":") {
      if (frame?.expect !== "colon") error(from, "冒号前缺少属性名");
      if (frame?.open === "{") frame.expect = "value";
      write(from);
      continue;
    }

    if (frame?.expect === "comma") {
      error(from, "此处前面缺少逗号 ,");
      frame.expect = frame.open === "{" ? "key" : "value";
    } else if (frame?.expect === "colon") {
      error(from, "属性名后缺少冒号 :");
      frame.expect = "value";
    } else if (!frame && last >= 0) {
      error(from, "根节点后有多余的内容");
    }

    // Infer a missing opener only where the following tokens cannot be a
    // normal value. A virtual frame participates in indentation, not folding.
    property.lastIndex = arrayItems.lastIndex = from;
    if ((!frame || frame.expect === "value") && (ch === '"' || !separator.test(ch))) {
      const open = property.test(input) ? "{"
        : frame?.open !== "[" && arrayItems.test(input) ? "[" : null;
      if (open) {
        error(from, "此处前面缺少起始括号 " + open);
        if (frame) frame.expect = "comma";
        frame = { open, from: -1, expect: open === "{" ? "key" : "value" };
        stack.push(frame);
        maxDepth = Math.max(maxDepth, stack.length);
      }
    }

    const key = frame?.expect === "key";
    const before = last < 0 ? "" : frame?.open === "{" && !key ? " " : "\n";
    if (frame) frame.expect = key ? "colon" : "comma";

    if (ch === "[" || ch === "{") {
      if (key) error(from, "对象中缺少属性名");
      write(from, before);
      stack.push({ open: ch, from, expect: ch === "{" ? "key" : "value" });
      maxDepth = Math.max(maxDepth, stack.length);
      continue;
    }

    if (ch === '"') {
      const { to, closed } = stringEnd(input, from, key);
      i = to;
      const raw = input.slice(from, i);
      const recoveredEnd = !key && /^"\s*[\[{]/.test(raw) && raw.endsWith('\\\\"') && !/[\s,}\]]/.test(input[i])
        ? overescapedEnd(input, from) : undefined;
      if (recoveredEnd !== undefined) {
        error(i - 3, "内嵌 JSON 的引号被重复转义，请去掉多余的反斜杠", i);
        i = recoveredEnd;
      } else {
        if (!closed) error(from, "字符串缺少结束双引号");
        for (const match of raw.matchAll(/\\(?:u[\da-fA-F]{4}|["\\/bfnrt])|(\\.?|[\x00-\x1f])/g)) {
          if (!match[1]) continue;
          const pos = from + match.index!;
          if (match[0][0] !== "\\") error(pos, "字符串中的控制字符必须转义");
          else error(pos, "无效的转义序列 " + match[0], pos + match[0].length);
        }
        if (!layout && closed && !key) {
          const text = embeddedJson(raw);
          if (text) embedded.push({ from, to: i, text });
        }
      }
    } else {
      while (i < input.length && !separator.test(input[i])) i++;
      const raw = input.slice(from, i);
      missingQuote.lastIndex = from;
      if (missingQuote.test(input)) {
        i = missingQuote.lastIndex;
        error(from, "字符串缺少起始双引号", i);
      } else if (key) error(from, "属性名必须用双引号包围", i);
      else if (!literal.test(raw)) error(from, "无效的 JSON 值，字符串需要用双引号包围", i);
    }
    write(from, before);
  }

  if (stack.length) checkIncomplete(stack.at(-1)!);
  for (const frame of stack) missingClose(frame);
  diagnostics.sort((a, b) => a.from - b.from);
  return { diagnostics, embedded, maxDepth, folds, text: pieces.join("") };
}

export function expandEmbedded(input: string, embedded: Embedded[], depth = 0): string {
  if (!embedded.length || depth >= 8) return input;
  const parts: string[] = [];
  let start = 0;
  for (const { from, to, text } of embedded) {
    parts.push(input.slice(start, from), expandEmbedded(text, analyzeJson(text).embedded, depth + 1));
    start = to;
  }
  return parts.join("") + input.slice(start);
}
