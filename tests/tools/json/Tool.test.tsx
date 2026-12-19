import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import JsonTool from "../../../src/tools/json/Tool";

const codeMirrorProps: Array<{
  basicSetup?: { foldGutter?: boolean };
  extensions?: unknown[];
  theme?: unknown;
  view?: {
    dispatch: ReturnType<typeof vi.fn>;
    scrollDOM: { scrollTo: ReturnType<typeof vi.fn> };
  };
}> = [];

vi.mock("@uiw/react-codemirror", () => ({
  default: ({
    value,
    onChange,
    "aria-label": ariaLabel,
    basicSetup,
    extensions,
    theme,
    hidden,
    readOnly,
    onCreateEditor
  }: {
    value: string;
    onChange: (value: string) => void;
    "aria-label"?: string;
    basicSetup?: { foldGutter?: boolean };
    extensions?: unknown[];
    theme?: unknown;
    hidden?: boolean;
    readOnly?: boolean;
    onCreateEditor?: (view: unknown, state: unknown) => void;
  }) => (
    <>
      {(() => {
        const view = {
          state: { doc: { length: value.length } },
          dispatch: vi.fn(({ changes }) => {
            if (changes) onChange(changes.insert);
          }),
          scrollDOM: { scrollTo: vi.fn() }
        };
        onCreateEditor?.(view, {});
        codeMirrorProps.push({ basicSetup, extensions, theme, view });
        return null;
      })()}
      <textarea
        aria-label={ariaLabel}
        hidden={hidden}
        readOnly={readOnly}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </>
  )
}));

describe("JsonTool", () => {
  it("uses a single editable JSON area without the legacy heading, description, or output block", () => {
    render(<JsonTool initialInput='{"name":"DevBox"}' />);

    expect(screen.queryByRole("heading", { name: "JSON 格式化" })).not.toBeInTheDocument();
    expect(screen.queryByText("格式化、压缩和校验 JSON。")).not.toBeInTheDocument();
    expect(screen.queryByText("暂无输出")).not.toBeInTheDocument();
    expect(screen.getByLabelText("JSON 输入")).toHaveValue('{"name":"DevBox"}');
  });

  it("writes formatted and minified JSON back into the editor", async () => {
    const user = userEvent.setup();
    render(<JsonTool initialInput='{"name":"DevBox","items":[1,2]}' />);

    const editor = screen.getByLabelText("JSON 输入");
    await user.click(screen.getByRole("button", { name: "格式化" }));

    expect(editor).toHaveValue('{\n  "name": "DevBox",\n  "items": [\n    1,\n    2\n  ]\n}');

    await user.click(screen.getByRole("button", { name: "压缩" }));

    expect(editor).toHaveValue('{"name":"DevBox","items":[1,2]}');
  });

  it("uses custom CodeMirror folding and theme extensions", () => {
    render(<JsonTool initialInput='{"name":"DevBox"}' />);

    const props = codeMirrorProps.at(-1);

    expect(props?.basicSetup?.foldGutter).toBe(false);
    expect(props?.extensions?.length).toBeGreaterThanOrEqual(4);
    expect(props?.theme).toBe("none");
  });

  it("formats broken input, counts errors and clears feedback as the user edits", async () => {
    const user = userEvent.setup();
    render(<JsonTool initialInput='{"name":"DevBox,"items":[1,2,]}' />);
    const editor = screen.getByLabelText("JSON 输入");
    await user.click(screen.getByRole("button", { name: "格式化" }));
    expect(editor).toHaveValue('{\n  "name": "DevBox,\n  "items": [\n    1,\n    2,\n  ]\n}');
    expect(screen.getByRole("status")).toHaveTextContent("JSON 中有 2 个错误");
    expect(screen.getByRole("button", { name: "压缩" })).toBeDisabled();
    await user.clear(editor);
    await user.paste('{"ok":true}');
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "压缩" })).toBeEnabled();
  });

  it("previews escaped content with all fold levels, preserving the editable source", async () => {
    const user = userEvent.setup();
    const input = JSON.stringify({ body: JSON.stringify({ data: [{ ok: true }] }) });
    render(<JsonTool initialInput={input} />);
    await user.click(screen.getByRole("button", { name: /展开内嵌 JSON/ }));
    const preview = screen.getByLabelText("内嵌 JSON 预览");
    expect(preview).toHaveAttribute("readonly");
    expect(preview).toHaveValue(JSON.stringify({ body: { data: [{ ok: true }] } }, null, 2));
    expect(screen.getByRole("button", { name: "展开 3 级" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "返回编辑" }));
    expect(screen.getByLabelText("JSON 输入")).toHaveValue(input);
    expect(screen.queryByLabelText("内嵌 JSON 预览")).not.toBeInTheDocument();
  });

  it("only offers a preview for complete embedded values and keeps the form body unchanged", async () => {
    const user = userEvent.setup();
    const request = { body: "bizContent=%7B%22id%22%3A1%7D" };
    const response = { body: { code: "1", data: { list: [{ ok: true }] } } };
    render(<JsonTool initialInput={JSON.stringify({ request })} />);
    expect(screen.queryByRole("button", { name: /展开内嵌 JSON/ })).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText("JSON 输入"));
    await user.paste(JSON.stringify({ request, response: { body: JSON.stringify(response.body) } }));
    await user.click(screen.getByRole("button", { name: "格式化" }));
    await user.click(screen.getByRole("button", { name: "展开内嵌 JSON (1)" }));
    expect(screen.getByLabelText("内嵌 JSON 预览")).toHaveValue(
      JSON.stringify({ request, response }, null, 2)
    );
  });

  it("enables level fold steps after formatting and disables them after minifying", async () => {
    const user = userEvent.setup();
    render(<JsonTool initialInput='{"a":{"b":{"c":{"d":1}}}}' />);

    expect(screen.getByRole("button", { name: "全部折叠" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "格式化" }));

    expect(screen.getByRole("button", { name: "全部折叠" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "展开 1 级" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "展开 2 级" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "展开 3 级" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "展开 4 级" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "全部展开" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "全部折叠" })).toHaveAttribute("data-progress", "complete");
    expect(screen.getByRole("button", { name: "展开 1 级" })).toHaveAttribute("data-progress", "complete");
    expect(screen.getByRole("button", { name: "全部展开" })).toHaveAttribute("data-progress", "current");

    await user.click(screen.getByRole("button", { name: "展开 2 级" }));

    expect(screen.getByRole("button", { name: "全部折叠" })).toHaveAttribute("data-progress", "complete");
    expect(screen.getByRole("button", { name: "展开 1 级" })).toHaveAttribute("data-progress", "complete");
    expect(screen.getByRole("button", { name: "展开 2 级" })).toHaveAttribute("data-progress", "current");
    expect(screen.getByRole("button", { name: "展开 3 级" })).toHaveAttribute("data-progress", "pending");
    expect(screen.getByRole("button", { name: "全部展开" })).toHaveAttribute("data-progress", "pending");

    await user.click(screen.getByRole("button", { name: "压缩" }));

    expect(screen.getByRole("button", { name: "全部折叠" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "全部展开" })).toBeDisabled();
  });

  it("keeps the editor viewport at the start after formatting long single-line JSON", async () => {
    const user = userEvent.setup();
    render(<JsonTool initialInput='{"rawText":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}' />);

    await user.click(screen.getByRole("button", { name: "格式化" }));

    await waitFor(() => {
      const view = codeMirrorProps.at(-1)?.view;

      expect(view?.dispatch).toHaveBeenCalledWith(expect.objectContaining({
        selection: { anchor: 0 }
      }));
      expect(view?.scrollDOM.scrollTo).toHaveBeenCalledWith({ left: 0, top: 0 });
    });
  });
});
