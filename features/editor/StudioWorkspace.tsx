import { Canvas } from "./Canvas";
import { RightSidebar } from "./RightSidebar";
import { Sidebar } from "./Sidebar";
import { Toolbar } from "./Toolbar";
import { TopBar } from "./TopBar";

export function StudioWorkspace() {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Toolbar />
        <Sidebar />
        <Canvas />
        <RightSidebar />
      </div>
    </div>
  );
}
