import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { searchTools } from "./toolSearch";
import type { ToolManifest } from "../tools/types";

interface HomeDashboardProps {
  tools: ToolManifest[];
  onOpenTool: (toolId: string, input?: unknown) => void;
}

export function HomeDashboard({ tools, onOpenTool }: HomeDashboardProps) {
  const [query, setQuery] = useState("");
  const visibleTools = useMemo(() => searchTools(tools, query), [tools, query]);

  return (
    <main className="home-dashboard">
      <label className="search-box">
        <Search size={18} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索工具..." />
      </label>
      {!visibleTools.length && <p className="privacy-note" role="status">未找到匹配的工具，请换个关键词。</p>}
      <section className="tool-grid">
        {visibleTools.map((tool) => (
          <ToolCard key={tool.id} tool={tool} onOpenTool={onOpenTool} />
        ))}
      </section>
    </main>
  );
}

function ToolCard({ tool, onOpenTool }: { tool: ToolManifest; onOpenTool: HomeDashboardProps["onOpenTool"] }) {
  const ToolIcon = tool.icon;

  return (
    <button
      aria-label={tool.name}
      className="tool-card"
      onClick={() => onOpenTool(tool.id)}
      title={tool.description}
    >
      <span className="tool-icon"><ToolIcon size={18} /></span>
      <span className="tool-name">{tool.name}</span>
    </button>
  );
}
