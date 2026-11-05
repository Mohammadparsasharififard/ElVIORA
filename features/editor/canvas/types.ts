export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportState {
  scale: number;
  position: Point;
  rotation: number;
}

export interface GuideLine {
  id: string;
  orientation: "horizontal" | "vertical";
  position: number;
  label?: string;
}
