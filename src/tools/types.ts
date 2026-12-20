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

export interface ToolManifest {
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  keywords: string[];
  icon: LucideIcon;
  component: ComponentType<ToolViewProps>;
}

export interface ToolViewProps {
  initialInput?: unknown;
  active?: boolean;
}

export interface SelectionMatch {
  toolId: string;
  confidence: number;
  input: string;
  reason: string;
}
