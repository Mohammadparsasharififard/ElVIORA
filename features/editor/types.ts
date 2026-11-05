export type EditorTool =
  | "select"
  | "pan"
  | "zoom"
  | "hand"
  | "brush"
  | "eraser"
  | "eyedropper"
  | "measure";

export type BlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "soft-light";

export type LayerType = "image" | "adjustment" | "procedure" | "group";

export interface EditorLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: BlendMode;
  parentId?: string;
  procedureId?: string;
  procedureKind?: "filler" | "thread-lift" | "botox";
}

export type SidebarSection = "patient" | "procedures" | "history";

export type RightPanelTab = "layers" | "analysis" | "properties" | "diagnostics";

export interface ToolDefinition {
  id: EditorTool;
  label: string;
  shortcut?: string;
}
