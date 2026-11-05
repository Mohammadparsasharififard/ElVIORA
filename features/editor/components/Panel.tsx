import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

interface PanelProps {
  title: string;
  children: ReactNode;
  className?: string;
  headerAction?: ReactNode;
}

export function Panel({ title, children, className, headerAction }: PanelProps) {
  return (
    <section
      className={cn(
        "flex min-h-0 flex-col border-border bg-panel",
        className
      )}
    >
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h2>
        {headerAction}
      </header>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </section>
  );
}
