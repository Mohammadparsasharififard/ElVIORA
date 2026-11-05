import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./features/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--elv-bg)",
        foreground: "var(--elv-fg)",
        muted: {
          DEFAULT: "var(--elv-muted)",
          foreground: "var(--elv-muted-fg)"
        },
        primary: {
          DEFAULT: "var(--elv-primary)",
          foreground: "var(--elv-primary-fg)"
        },
        border: "var(--elv-border)",
        panel: {
          DEFAULT: "var(--elv-panel)",
          elevated: "var(--elv-panel-elevated)"
        },
        canvas: {
          DEFAULT: "var(--elv-canvas)",
          grid: "var(--elv-canvas-grid)"
        },
        toolbar: "var(--elv-toolbar)",
        accent: {
          DEFAULT: "var(--elv-accent)",
          muted: "var(--elv-accent-muted)"
        }
      },
      fontFamily: {
        display: ["var(--font-elv-display)", "Georgia", "serif"],
        sans: ["var(--font-elv-body)", "Segoe UI", "sans-serif"]
      },
      borderRadius: {
        lg: "0.75rem",
        md: "0.5rem",
        sm: "0.375rem"
      },
      keyframes: {
        "elv-fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" }
        },
        "elv-soft-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" }
        }
      },
      animation: {
        "elv-fade-up": "elv-fade-up 0.45s ease-out both",
        "elv-soft-in": "elv-soft-in 0.35s ease-out both"
      }
    }
  },
  plugins: []
};

export default config;
