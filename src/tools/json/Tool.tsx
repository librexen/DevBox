import { useCallback, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import {
  foldable,
  foldedRanges,
  foldEffect,
  foldGutter,
  foldService,
  HighlightStyle,
  syntaxHighlighting,
  unfoldEffect
} from "@codemirror/language";
import { linter, nextDiagnostic } from "@codemirror/lint";
import { closeHoverTooltips, EditorView, hasHoverTooltips, type ViewUpdate } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import type { ToolViewProps } from "../types";
import { analyzeJson, expandEmbedded } from "./analysis";
import { createJsonFoldSteps, type JsonFoldStep } from "./folding";
import { formatJson, minifyJson } from "./logic";

const jsonEditorTheme = EditorView.theme({
  "&": {
    backgroundColor: "var(--surface)",
    color: "var(--text)"
  },
  ".cm-content": {
    caretColor: "var(--accent)"
  },
  ".cm-cursor": {
    borderLeftColor: "var(--accent)"
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "var(--accent-bg)"
  },
  ".cm-line": {
    padding: "0 12px"
  },
  ".cm-foldGutter .cm-gutterElement": {
    display: "grid",
    placeItems: "center"
  }
});

const jsonHighlightStyle = HighlightStyle.define([
  { tag: tags.propertyName, color: "var(--syntax-property)" },
  { tag: tags.string, color: "var(--syntax-string)" },
  { tag: tags.number, color: "var(--syntax-number)" },
  { tag: tags.bool, color: "var(--syntax-keyword)" },
  { tag: tags.null, color: "var(--danger-text)" },
  { tag: tags.punctuation, color: "var(--syntax-punctuation)" },
  { tag: tags.invalid, color: "var(--danger-text)" }
]);

const jsonFoldGutter = foldGutter({
  markerDOM(open) {
    const marker = document.createElement("span");
    marker.className = "json-fold-marker";
    marker.textContent = open ? "-" : "+";
    marker.setAttribute("aria-hidden", "true");
    return marker;
  }
});

const basicSetup = {
  lineNumbers: true,
  foldGutter: false,
  highlightActiveLine: true,
  highlightActiveLineGutter: true
};

// The gutter queries each visible line separately. Share one scan with the
// linter, including for documents the strict syntax tree cannot fully parse.
type EditorDocument = EditorView["state"]["doc"];
const documents = new WeakMap<EditorDocument, ReturnType<typeof analyzeJson>>();
function documentAnalysis(doc: EditorDocument) {
  let result = documents.get(doc);
  if (!result) {
    result = analyzeJson(doc.toString());
    documents.set(doc, result);
  }
  return result;
}

const jsonExtensions = [
  linter(view => documentAnalysis(view.state.doc).diagnostics, { delay: 100 }),
  EditorView.domEventHandlers({
    mouseover(event, view) {
      // A tooltip near the top of the editor can cover the next error.
      if (event.target instanceof Element && event.target.closest(".cm-lintRange-error")
        && hasHoverTooltips(view.state)) {
        view.dispatch({ effects: closeHoverTooltips });
      }
    }
  }),
  foldService.of((state, start, end) => {
    if (end <= start) return null;
    const to = documentAnalysis(state.doc).folds.get(end - 1);
    return to !== undefined && to > end ? { from: end, to } : null;
  }),
  json(),
  jsonFoldGutter,
  syntaxHighlighting(jsonHighlightStyle),
  jsonEditorTheme
];

export default function JsonTool({ initialInput }: ToolViewProps) {
  const [{ input, source }, setSource] = useState(() => {
    const input = String(initialInput ?? "").replace(/\r\n?/g, "\n");
    return { input, source: analyzeJson(input) };
  });
  // Shortcut imports already arrive with the formatter's two-space indentation.
  const [jsonMode, setJsonMode] = useState<"raw" | "formatted" | "minified">(
    input.includes("\n") ? "formatted" : "raw"
  );
  const [activeFoldStepId, setActiveFoldStepId] = useState<JsonFoldStep["id"]>("expand");
  const editorViewRef = useRef<EditorView | null>(null);
  const previewViewRef = useRef<EditorView | null>(null);
  const [preview, setPreview] = useState(false);
  const expanded = useMemo(
    () => preview ? formatJson(expandEmbedded(input, source.embedded)) : "",
    [input, source, preview]
  );
  const result = useMemo(() => preview ? analyzeJson(expanded) : source, [preview, expanded, source]);
  const foldSteps = useMemo(() => createJsonFoldSteps(result.maxDepth), [result.maxDepth]);
  const canUseFoldSteps = (preview || jsonMode === "formatted") && result.maxDepth > 0;
  const activeViewRef = preview ? previewViewRef : editorViewRef;

  function applyJsonAction(action: "format" | "minify") {
    if (!input.trim()) return;
    const text = action === "format" ? formatJson(input) : minifyJson(input);
    const view = editorViewRef.current;
    if (view) foldJsonToLevel(view, "all");
    // Apply the whole change as a single undoable edit. Waiting for the
    // controlled value can overwrite keystrokes made just after a paste.
    if (view && text !== input) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        userEvent: "input.format"
      });
    }
    setJsonMode(action === "format" ? "formatted" : "minified");
    setActiveFoldStepId("expand");
    resetEditorViewport();
  }

  const handleInputChange = useCallback((input: string, update?: ViewUpdate) => {
    setSource({ input, source: update ? documentAnalysis(update.state.doc) : analyzeJson(input) });
    setJsonMode("raw");
    setActiveFoldStepId("expand");
  }, []);

  function togglePreview() {
    setPreview(!preview);
    setActiveFoldStepId("expand");
    if (!preview && editorViewRef.current) foldJsonToLevel(editorViewRef.current, "all");
  }

  function goToError() {
    const view = activeViewRef.current;
    if (!view) return;
    foldJsonToLevel(view, "all");
    setActiveFoldStepId("expand");
    view.focus();
    nextDiagnostic(view);
  }

  function applyFoldStep(step: JsonFoldStep) {
    if (!canUseFoldSteps) return;

    setActiveFoldStepId(step.id);
    requestAnimationFrame(() => {
      const view = activeViewRef.current;
      if (!view) return;

      foldJsonToLevel(view, step.level);
      resetEditorViewport();
    });
  }

  function resetEditorViewport() {
    requestAnimationFrame(() => {
      const view = activeViewRef.current;
      if (!view) return;

      view.dispatch({
        selection: { anchor: 0 },
        effects: EditorView.scrollIntoView(0, {
          x: "start",
          y: "start",
          xMargin: 0,
          yMargin: 0
        })
      });
      view.scrollDOM.scrollTo({ left: 0, top: 0 });
      requestAnimationFrame(() => {
        view.scrollDOM.scrollTo({ left: 0, top: 0 });
      });
    });
  }

  return (
    <section className="json-tool-panel" aria-label="JSON 格式化工具">
      <CodeMirror
        aria-label="JSON 输入"
        hidden={preview}
        basicSetup={basicSetup}
        className="json-editor"
        extensions={jsonExtensions}
        height="100%"
        placeholder='{"name":"DevBox"}'
        theme="none"
        value={input}
        onCreateEditor={(view) => {
          editorViewRef.current = view;
        }}
        onChange={handleInputChange}
      />
      {preview && (
        <CodeMirror
          aria-label="内嵌 JSON 预览"
          basicSetup={basicSetup}
          className="json-editor"
          extensions={jsonExtensions}
          height="100%"
          theme="none"
          value={expanded}
          readOnly
          onCreateEditor={(view) => {
            previewViewRef.current = view;
          }}
        />
      )}
      <div className="tool-actions json-tool-actions">
        {preview ? (
          <>
            <button className="primary" onClick={togglePreview}>返回编辑</button>
            <span className="json-preview-label">内嵌 JSON · 只读预览</span>
          </>
        ) : (
          <>
            <button className="primary" onClick={() => applyJsonAction("format")}>格式化</button>
            <button disabled={source.diagnostics.length > 0} onClick={() => applyJsonAction("minify")}>压缩</button>
            {source.embedded.length > 0 && (
              <button onClick={togglePreview} title="在只读视图中展开，保留原始字符串">
                展开内嵌 JSON ({source.embedded.length})
              </button>
            )}
          </>
        )}
        <JsonFoldProgress
          activeStepId={activeFoldStepId}
          disabled={!canUseFoldSteps}
          steps={foldSteps}
          onSelect={applyFoldStep}
        />
      </div>
      {result.diagnostics.length > 0 && (
        <button className="error-text json-errors" onClick={goToError}>
          <span role="status">{preview ? "预览中" : "JSON 中"}有 {result.diagnostics.length} 个错误</span>
          <span>定位错误 ↓</span>
        </button>
      )}
    </section>
  );
}

function JsonFoldProgress({
  activeStepId,
  disabled,
  steps,
  onSelect
}: {
  activeStepId: JsonFoldStep["id"];
  disabled: boolean;
  steps: JsonFoldStep[];
  onSelect: (step: JsonFoldStep) => void;
}) {
  const activeIndex = Math.max(0, steps.findIndex((step) => step.id === activeStepId));

  return (
    <div
      aria-label="JSON 折叠层级"
      className={`json-fold-progress ${disabled ? "disabled" : ""}`}
      role="group"
    >
      <div className="json-fold-track" aria-hidden="true" />
      {steps.map((step, index) => {
        const progressState = disabled
          ? "disabled"
          : index < activeIndex
            ? "complete"
            : index === activeIndex
              ? "current"
              : "pending";

        return (
          <div
            className="json-fold-step-wrap"
            data-progress={progressState}
            key={step.id}
          >
          <button
            aria-label={step.label}
            aria-pressed={!disabled && activeStepId === step.id}
            className="json-fold-step"
            data-progress={progressState}
            disabled={disabled}
            onClick={() => onSelect(step)}
            type="button"
          >
            <span className="json-fold-dot" aria-hidden="true" />
          </button>
          <span className="json-fold-tooltip" aria-hidden="true">{step.label}</span>
        </div>
        );
      })}
    </div>
  );
}

function foldJsonToLevel(view: EditorView, level: JsonFoldStep["level"]) {
  if (typeof view.state?.field !== "function") return;

  const effects: Array<ReturnType<typeof foldEffect.of> | ReturnType<typeof unfoldEffect.of>> = [];

  foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => {
    effects.push(unfoldEffect.of({ from, to }));
  });

  if (level !== "all") {
    const seenRanges = new Set<string>();

    for (let lineNumber = 1; lineNumber <= view.state.doc.lines; lineNumber += 1) {
      const line = view.state.doc.line(lineNumber);
      const indentLevel = getFormattedJsonIndentLevel(line.text);
      const shouldFold = level === 0 ? indentLevel === 0 : indentLevel >= level;
      if (!shouldFold) continue;

      const range = foldable(view.state, line.from, line.to);
      if (!range) continue;

      const key = `${range.from}:${range.to}`;
      if (seenRanges.has(key)) continue;

      seenRanges.add(key);
      effects.push(foldEffect.of(range));
    }
  }

  if (effects.length > 0) {
    view.dispatch({ effects });
  }
}

function getFormattedJsonIndentLevel(lineText: string) {
  return Math.floor((lineText.match(/^ */)?.[0].length ?? 0) / 2);
}
