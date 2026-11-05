import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--mk-ink-rgb) / <alpha-value>)",
        paper: "rgb(var(--mk-paper-rgb) / <alpha-value>)",
        forest: {
          DEFAULT: "rgb(var(--mk-forest-rgb) / <alpha-value>)",
          deep: "rgb(var(--mk-forest-deep-rgb) / <alpha-value>)",
          mist: "rgb(var(--mk-forest-mist-rgb) / <alpha-value>)"
        },
        gold: {
          DEFAULT: "rgb(var(--mk-gold-rgb) / <alpha-value>)",
          soft: "rgb(var(--mk-gold-soft-rgb) / <alpha-value>)",
          mute: "rgb(var(--mk-gold-mute-rgb) / <alpha-value>)"
        },
        line: "rgb(var(--mk-line-rgb) / <alpha-value>)",
        muted: "rgb(var(--mk-muted-rgb) / <alpha-value>)"
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-body)", "Segoe UI", "sans-serif"]
      },
      keyframes: {
        "mk-rise": {
          "0%": { opacity: "0", transform: "translateY(1.25rem)" },
          "100%": { opacity: "1", transform: "translateY(0)" }
        },
        "mk-fade": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" }
        },
        "mk-drift": {
          "0%, 100%": { transform: "translateY(0) scale(1)" },
          "50%": { transform: "translateY(-12px) scale(1.02)" }
        },
        "mk-shimmer": {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "100% 50%" }
        }
      },
      animation: {
        "mk-rise": "mk-rise 0.9s cubic-bezier(0.22, 1, 0.36, 1) both",
        "mk-fade": "mk-fade 1.1s ease both",
        "mk-drift": "mk-drift 14s ease-in-out infinite",
        "mk-shimmer": "mk-shimmer 8s ease infinite alternate"
      }
    }
  },
  plugins: []
};

export default config;
