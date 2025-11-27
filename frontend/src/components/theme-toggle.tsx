"use client"

import { useTheme } from "./providers/theme-provider"
import { Moon, Sun } from "lucide-react"
import { clsx } from "clsx"

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === "dark"

  return (
    <button
      type="button"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggleTheme}
      className={clsx(
        "inline-flex items-center gap-2 rounded-md border",
        "px-3 py-2 text-sm font-medium",
        "panel-border panel-bg",
        "transition-colors hover:opacity-90",
        className
      )}
    >
      {isDark ? (
        <>
          <Sun className="h-4 w-4" />
          <span>Light</span>
        </>
      ) : (
        <>
          <Moon className="h-4 w-4" />
          <span>Dark</span>
        </>
      )}
    </button>
  )
}