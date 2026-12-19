import type { ReactNode } from "react";

interface ToolPanelProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function ToolPanel({ title, description, children }: ToolPanelProps) {
  return (
    <section className="tool-panel" aria-label={title} aria-description={description}>
      {children}
    </section>
  );
}

export function ErrorText({ error }: { error?: string }) {
  if (!error) return null;
  return <div className="error-text" role="alert">{error}</div>;
}

export function OutputBlock({ value }: { value: string }) {
  return <pre className="output-block">{value || "暂无输出"}</pre>;
}
