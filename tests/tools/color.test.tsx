import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import ColorTool from "../../src/tools/color/Tool";
import { convertColor, parseColor, rgbToHex } from "../../src/tools/color/logic";
import { colorSchemes, fromPicker, historyKey, historyLimit, readHistory, toPicker } from "../../src/tools/color/palette";

describe("color conversion and palettes", () => {
  it("retains alpha and wraps hue without trimming precision in the picker", () => {
    expect(convertColor("hsla(-120, 100%, 50%, 0.5)").hex).toBe("#0000ff80");
    for (const value of ["#42a0ff", "#fe01f5", "#000000", "#ffffff", "#abc12300", "#12479a80"]) {
      expect(rgbToHex(fromPicker(toPicker(parseColor(value))))).toBe(value);
    }
    const black = toPicker(parseColor("#000"), 240);
    expect(fromPicker({ ...black, saturation: 1, brightness: 1 })).toEqual(parseColor("#00f"));
    for (const invalid of ["hsl(0,0%,110%)", "hsl(?,50%,30%)", "rgb(1,,3)", "rgba(1,2,3,4,5)"]) {
      expect(() => parseColor(invalid)).toThrow();
    }
  });

  it("uses the current base and five distinct colors even at the extremes", () => {
    for (const value of ["#000000", "#ffffff", "#777777", "#123456", "#ff0000"]) {
      const schemes = colorSchemes(parseColor(value));
      expect(schemes).toHaveLength(6);
      for (const scheme of schemes) {
        expect(scheme.colors).toContain(value);
        expect(new Set(scheme.colors).size).toBe(5);
        expect(scheme.colors.every(color => /^#[0-9a-f]{6}$/.test(color))).toBe(true);
      }
    }
    const red = colorSchemes(parseColor("#f00"));
    expect(red.find(s => s.name === "互补色")?.colors).toContain("#00ffff");
    expect(red.find(s => s.name === "三角色")?.colors).toEqual(expect.arrayContaining(["#00ff00", "#0000ff"]));
  });
});

describe("color editor", () => {
  beforeEach(() => localStorage.clear());

  it("records just the final selection of a drag, including when released outside the plane", async () => {
    const user = userEvent.setup();
    render(<ColorTool initialInput="#f00" />);
    const plane = screen.getByRole("group", { name: /调色盘/ });
    plane.getBoundingClientRect = () => new DOMRect(10, 10, 100, 100);
    plane.setPointerCapture = () => {};
    plane.hasPointerCapture = () => true;
    await user.pointer([
      { keys: "[MouseLeft>]", target: plane, coords: { clientX: 20, clientY: 40 } },
      { target: plane, coords: { clientX: 160, clientY: 60 } }
    ]);
    expect(screen.getByLabelText("颜色值")).toHaveValue("#800000");
    expect(readHistory()).toEqual([]);
    await user.pointer({ keys: "[/MouseLeft]", target: plane, coords: { clientX: 160, clientY: 60 } });
    expect(readHistory()).toEqual(["#800000"]);
  });

  it("updates schemes from input, copies a whole scheme and reapplies its swatches", async () => {
    const user = userEvent.setup();
    render(<ColorTool />);
    const input = screen.getByLabelText("颜色值");
    fireEvent.change(input, { target: { value: "rgba(255, 0, 0, 0.5)" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByLabelText("透明度")).toHaveValue("50");
    expect(readHistory()).toEqual(["#ff000080"]);
    const complement = within(screen.getByRole("region", { name: "互补色" }));
    const values = complement.getAllByRole("button", { name: /应用/ }).map(b => b.textContent);
    await user.click(complement.getByRole("button", { name: "复制互补色" }));
    expect(await navigator.clipboard.readText()).toBe(values.join(", "));
    await user.click(complement.getByRole("button", { name: "应用 #00ffff" }));
    expect(input).toHaveValue("#00ffff");
    await user.click(screen.getByRole("button", { name: "使用历史颜色 #ff000080" }));
    expect(input).toHaveValue("#ff000080");
    expect(readHistory()).toEqual(["#ff000080", "#00ffff"]);
  });

  it("bounds and restores local history, rejecting invalid and partial inputs", () => {
    localStorage.setItem(historyKey, "bad json");
    const { unmount } = render(<ColorTool />);
    const input = screen.getByLabelText("颜色值");
    for (let i = 0; i <= historyLimit; i++) {
      fireEvent.change(input, { target: { value: "rgb(" + i + ",0,0)" } });
      fireEvent.blur(input);
    }
    expect(readHistory()).toHaveLength(historyLimit);
    expect(readHistory()).not.toContain("#000000");
    const last = readHistory()[0];
    fireEvent.change(input, { target: { value: "invalid" } });
    fireEvent.blur(input);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(readHistory()[0]).toBe(last);
    unmount();
    render(<ColorTool />);
    expect(screen.getByLabelText("颜色值")).toHaveValue(last);
    fireEvent.click(screen.getByRole("button", { name: "清空" }));
    expect(localStorage.getItem(historyKey)).toBeNull();
  });
});
