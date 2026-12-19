import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import RandomTool from "../../../src/tools/random/Tool";
import { generateRandomStrings } from "../../../src/tools/random/logic";

const group = (name: string) => screen.getByRole("checkbox", { name });
const custom = () => screen.getByRole("textbox", { name: "自定义字符集" });
const output = () => screen.getByRole("region", { name: "随机数生成" }).querySelector("pre")?.textContent;

afterEach(() => { vi.restoreAllMocks(); });

describe("random string character sets", () => {
  it("defaults to letters and digits and updates as groups are toggled", async () => {
    const user = userEvent.setup();
    render(<RandomTool />);
    expect(group("数字")).toBeChecked();
    expect(group("大写英文字母")).toBeChecked();
    expect(group("小写英文字母")).toBeChecked();
    expect(group("符号")).not.toBeChecked();
    expect(group("仅使用自定义")).not.toBeChecked();
    expect(output()).toMatch(/^[A-Za-z0-9]{16}(\n[A-Za-z0-9]{16}){4}$/);

    await user.click(group("大写英文字母"));
    await user.click(group("小写英文字母"));
    expect(output()).toMatch(/^[0-9\n]+$/);
    await user.click(group("数字"));
    expect(screen.getByText(/至少选择一种字符集/)).toBeInTheDocument();
    expect(output()).toBeUndefined();

    await user.click(group("符号"));
    expect(output()).toMatch(/^[!@#$%^&*_+=\n-]+$/);
    await user.click(group("符号"));
    await user.type(custom(), "甲");
    expect(output()).toBe(Array(5).fill("甲".repeat(16)).join("\n"));
  });

  it("supports a custom-only alphabet and restores previous selections", async () => {
    const user = userEvent.setup();
    render(<RandomTool />);
    await user.click(group("数字"));
    await user.click(group("仅使用自定义"));
    expect(group("大写英文字母")).toBeDisabled();
    expect(screen.getByText("请输入自定义字符集")).toBeInTheDocument();

    await user.click(custom());
    await user.paste("😀");
    const expected = Array(5).fill("😀".repeat(16)).join("\n");
    expect(output()).toBe(expected);
    await user.click(screen.getByRole("button", { name: "重新生成" }));
    expect(output()).toBe(expected);

    await user.click(group("仅使用自定义"));
    expect(group("数字")).not.toBeChecked();
    expect(group("大写英文字母")).toBeChecked();
    expect(group("小写英文字母")).toBeChecked();
    expect(custom()).toHaveValue("😀");
  });

  it("deduplicates characters across custom and built-in groups before sampling", () => {
    vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
      if (array instanceof Uint32Array) array.set([0, 9, 10, 11, 12]);
      return array;
    });
    expect(generateRandomStrings({
      count: 1, length: 5, useDigits: true, customChars: "9甲甲😀0"
    })).toEqual(["09甲😀0"]);
  });
});
