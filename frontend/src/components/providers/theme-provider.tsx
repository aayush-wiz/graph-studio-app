"use client"

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"

type Theme = "dark" | "light"

type ThemeContextValue = {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function getInitialTheme(): Theme {
  try {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem("theme") : null
    if (stored === "dark" || stored === "light") return stored
    // Default to light if no stored preference
    return "light"
  } catch {
    // On error, fall back to light
    return "light"
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement
  const body = document.body

  root.dataset.theme = theme
  // Keep native UI components in sync
  root.style.colorScheme = theme

  // Swap core background/text classes on body
  const darkBg = "bg-slate-950"
  const darkText = "text-slate-100"
  const lightBg = "bg-white"
  const lightText = "text-slate-900"

  body.classList.remove(theme === "dark" ? lightBg : darkBg)
  body.classList.remove(theme === "dark" ? lightText : darkText)
  body.classList.add(theme === "dark" ? darkBg : lightBg)
  body.classList.add(theme === "dark" ? darkText : lightText)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, _setTheme] = useState<Theme>(() => getInitialTheme())

  useEffect(() => {
    applyTheme(theme)
    try {
      window.localStorage.setItem("theme", theme)
    } catch {}
  }, [theme])

  const setTheme = useCallback((t: Theme) => _setTheme(t), [])
  const toggleTheme = useCallback(() => {
    _setTheme((prev) => (prev === "dark" ? "light" : "dark"))
  }, [])

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider")
  return ctx
}