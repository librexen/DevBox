import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";

export type ToolCategory =
  | "encoding"
  | "data"
  | "time"
  | "network"
  | "security"
  | "media"
  | "text";

export type ToolPermission =
  | "local-only"
  | "clipboard"
  | "network"
  | "file-read"
  | "file-write"
  | "tcp"
  | "system";

export interface ToolManifest {
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  keywords: string[];
  icon: LucideIcon;
  permissions: ToolPermission[];
  supportsSelection: boolean;
  component: ComponentType<ToolViewProps>;
}

export interface ToolViewProps {
  initialInput?: unknown;
  active?: boolean;
}

export interface SelectionMatch {
  toolId: string;
  confidence: number;
  input: unknown;
  reason: string;
}

export interface ToolMatcher {
  id: string;
  maxInputBytes: number;
  match(text: string): SelectionMatch | null;
}
