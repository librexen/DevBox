import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync("src/styles.css", "utf8");

function rule(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = styles.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match?.[1] ?? "";
}

function allRules(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...styles.matchAll(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "g"))].map((match) => match[1]).join("\n");
}

describe("design specification styles", () => {
  it("uses fixed sidebar dimensions from the v2 design without a custom title bar", () => {
    expect(rule(".app-shell")).toContain("grid-template-columns: 180px 1fr");
    expect(rule(".sidebar")).toContain("width: 180px");
    expect(rule(".nav-item")).toContain("height: 30px");
    expect(styles).not.toContain(".title-bar");
    expect(styles).not.toContain(".traffic-light");
  });

  it("uses compact five-column home cards from the v2 design", () => {
    expect(rule(".tool-grid")).toContain("grid-template-columns: repeat(5, 124px)");
    expect(rule(".tool-card")).toContain("width: 124px");
    expect(rule(".tool-card")).toContain("height: 88px");
    expect(rule(".tool-icon")).toContain("width: 32px");
    expect(rule(".tool-icon")).toContain("height: 32px");
  });

  it("supports three through six home grid columns with six as the maximum", () => {
    expect(styles).toContain("@media (min-width: 1014px)");
    expect(styles).toContain("max-width: 794px");
    expect(styles).toContain("width: min(794px, 100%)");
    expect(styles).toContain("grid-template-columns: repeat(6, 124px)");
    expect(styles).toContain("@media (max-width: 879px)");
    expect(styles).toContain("max-width: 526px");
    expect(styles).toContain("grid-template-columns: repeat(4, 124px)");
    expect(styles).toContain("@media (max-width: 737px)");
    expect(styles).toContain("max-width: 392px");
    expect(styles).toContain("grid-template-columns: repeat(3, 124px)");
    expect(styles).not.toContain("repeat(7, 124px)");
  });

  it("removes collapsed sidebar and closable tab styles", () => {
    expect(styles).not.toContain(".is-collapsed");
    expect(styles).not.toContain(".collapse-button");
    expect(styles).not.toContain(".tab-close");
  });

  it("hides sidebar scrollbars without leaving a scrollbar corner", () => {
    expect(rule(".tab-scroll")).toContain("overflow-x: hidden");
    expect(rule(".tab-scroll")).toContain("scrollbar-width: none");
    expect(rule(".tab-scroll::-webkit-scrollbar")).toContain("height: 0");
    expect(rule(".tab-scroll::-webkit-scrollbar-corner")).toContain("background: transparent");
  });

  it("applies search focus styling to the full search box", () => {
    expect(rule(".search-box:focus-within")).toContain("border-color: var(--accent-border)");
    expect(rule(".search-box:focus-within")).toContain("box-shadow: 0 0 0 3px var(--accent-bg)");
    expect(rule(".search-box input:focus")).toContain("box-shadow: none");
    expect(rule(".search-box input:focus-visible")).toContain("outline: 0");
  });

  it("supports explicit light and dark theme overrides", () => {
    expect(rule(":root[data-theme=\"light\"]")).toContain("--bg: #ffffff");
    expect(rule(":root[data-theme=\"dark\"]")).toContain("--bg: #0a0a0b");
  });

  it("styles selects to match text inputs", () => {
    const selectRules = allRules("select");
    expect(selectRules).toContain("appearance: none");
    expect(selectRules).toContain("height: 36px");
    expect(selectRules).toContain("background-image:");
    expect(selectRules).toContain("padding: 9px 34px 9px 10px");
  });

  it("keeps JSON editor scrolling inside the editor with compact spacing", () => {
    expect(rule(".content-area.json-content-area")).toContain("overflow: hidden");
    expect(rule(".content-area.json-content-area")).toContain("padding-block: 16px");
    expect(rule(".json-tool-panel")).toContain("height: calc(100vh - 32px)");
    expect(rule(".json-tool-panel")).toContain("max-width: none");
    expect(rule(".json-tool-panel")).toContain("overflow: hidden");
    expect(styles).toMatch(/\.json-editor,\s*\.json-editor \.cm-editor\s*\{[^}]*min-width: 0/);
    expect(styles).toMatch(/\.json-editor \.cm-editor\s*\{[^}]*font-size: 13px/);
    expect(rule(".json-editor .cm-scroller")).toContain("overflow: auto");
    expect(rule(".json-editor .cm-content")).not.toContain("min-width: 100%");
    expect(rule(".json-editor .cm-line")).toContain("min-width: max-content");
    expect(rule(':root,\n:root[data-theme="dark"]')).toContain("--syntax-property:");
    expect(rule(":root[data-theme=\"light\"]")).toContain("--syntax-string:");
    expect(rule(":root[data-theme=\"dark\"]")).toContain("--syntax-string:");
  });

  it("keeps JSON editor focus outline without a focus shadow", () => {
    const focusRule = rule(".json-editor .cm-editor.cm-focused");

    expect(focusRule).toContain("border-color: var(--accent-border)");
    expect(focusRule).not.toContain("box-shadow");
  });

  it("styles JSON fold progress as a thick filled progress bar", () => {
    expect(rule(".json-fold-step-wrap:not(:last-child)::after")).toContain("height: 3px");
    expect(rule(".json-fold-step-wrap[data-progress=\"complete\"]:not(:last-child)::after")).toContain("background: var(--accent)");
    expect(rule(".json-fold-step-wrap[data-progress=\"current\"]:not(:last-child)::after")).not.toContain("background: var(--accent)");
    expect(rule(".json-fold-step[data-progress=\"complete\"],\n.json-fold-step[data-progress=\"current\"]")).toContain("border-color: var(--accent)");
  });
});
