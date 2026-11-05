"use client";

import { Moon, Sparkles, Sun } from "lucide-react";

import { useTheme } from "@/components/theme/ThemeProvider";
import { Button } from "@/components/ui/button";

export function TopBar() {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="flex h-11 shrink-0 items-center justify-between border-b border-border/80 bg-toolbar/90 px-4 backdrop-blur-sm">
      <div className="flex items-center gap-2.5">
        <Sparkles className="h-4 w-4 text-primary" aria-hidden />
        <span className="font-display text-lg font-semibold tracking-[0.04em] text-foreground">
          ElVIORA
        </span>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          Aesthetic Planning
        </span>
      </div>
      <div className="flex items-center gap-3">
        <p className="hidden max-w-md truncate text-[11px] text-muted-foreground md:block">
          Visual planning for consultation only — not a clinical outcome guarantee.
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={toggleTheme}
          className="h-8 gap-1.5 px-2 text-muted-foreground hover:text-foreground"
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
          <span className="text-[11px]">{theme === "dark" ? "Light" : "Dark"}</span>
        </Button>
      </div>
    </header>
  );
}
