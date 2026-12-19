import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import Base64Tool from "../../src/tools/base64/Tool";
import HtmlEntityTool from "../../src/tools/html-entity/Tool";
import UnicodeTool from "../../src/tools/unicode/Tool";
import UrlCodecTool from "../../src/tools/url/UrlCodecTool";

describe("two-way codec editors", () => {
  it.each([
    [Base64Tool, "Base64 编码", "你好 DevBox", "5L2g5aW9IERldkJveA==", "YQ", "a"],
    [UrlCodecTool, "URL 编码", "a b&c", "a%20b%26c", "%2f%20%2b", "/ +"],
    [UnicodeTool, "Unicode 转义", "A😀", "\\u0041\\ud83d\\ude00", "\\u4F60\\u597D", "你好"],
    [HtmlEntityTool, "HTML 实体", "<span>", "&lt;span&gt;", "&#60;b&#62;", "<b>"]
  ] as const)("links both inputs for %s (%s)", async (Tool, label, plain, encoded, alternative, decoded) => {
    const user = userEvent.setup();
    render(<Tool />);
    const left = screen.getByRole("textbox", { name: "原文" });
    const right = screen.getByRole("textbox", { name: label });
    expect(screen.getAllByRole("textbox")).toEqual([left, right]);
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();

    await user.click(left);
    await user.paste(plain);
    expect(right).toHaveValue(encoded);

    await user.clear(right);
    expect(left).toHaveValue("");
    await user.paste(alternative);
    expect(left).toHaveValue(decoded);
    expect(right).toHaveValue(alternative);

    await user.clear(left);
    expect(right).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    [Base64Tool, "Y", "Q", "a"],
    [UrlCodecTool, "%E4%BD", "%A0", "你"]
  ] as const)("recovers when a partial %s value is completed", async (Tool, partial, rest, decoded) => {
    const user = userEvent.setup();
    render(<Tool />);
    const [left, right] = screen.getAllByRole("textbox");

    await user.type(left, "hello");
    await user.click(right);
    await user.keyboard("{Control>}a{/Control}");
    await user.paste(partial);
    expect(right).toHaveValue(partial);
    expect(right).toHaveAccessibleDescription(screen.getByRole("alert").textContent!);
    expect(left).toHaveValue("");

    await user.paste(rest);
    expect(left).toHaveValue(decoded);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("decodes initial selections and switches direction when the left side is edited", async () => {
    const user = userEvent.setup();
    render(<UrlCodecTool initialInput="%2f%0A" />);
    const [left, right] = screen.getAllByRole("textbox");
    expect(left).toHaveValue("/\n");
    expect(right).toHaveValue("%2f%0A");
    await user.type(left, "你好");
    expect(right).toHaveValue("%2F%0A%E4%BD%A0%E5%A5%BD");
  });
});
