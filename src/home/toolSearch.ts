import type { ToolManifest } from "../tools/types";

export function searchTools(tools: ToolManifest[], query: string): ToolManifest[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return tools;
  return tools.filter((tool) => {
    const haystack = [tool.name, tool.description, tool.category, ...tool.keywords].join(" ").toLowerCase();
    return haystack.includes(normalized);
  });
}
