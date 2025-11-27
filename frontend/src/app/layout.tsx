import type { Metadata } from "next"
import { Geist, Geist_Mono, Poppins } from "next/font/google"
import "./globals.css"

import { AuthProvider } from "../components/providers/auth-provider"
import { ThemeProvider } from "../components/providers/theme-provider"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
})

export const metadata: Metadata = {
  title: "Graph Studio",
  description: "AI-assisted graph generation, editing, and animation platform",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const themeInitScript = `
    try {
      var stored = localStorage.getItem('theme');
      var theme = (stored === 'dark' || stored === 'light') ? stored : 'light';
      var root = document.documentElement;
      var body = document.body;
      root.dataset.theme = theme;
      root.style.colorScheme = theme;
      var darkBg = 'bg-slate-950';
      var darkText = 'text-slate-100';
      var lightBg = 'bg-white';
      var lightText = 'text-slate-900';
      body.classList.remove(theme === 'dark' ? lightBg : darkBg);
      body.classList.remove(theme === 'dark' ? lightText : darkText);
      body.classList.add(theme === 'dark' ? darkBg : lightBg);
      body.classList.add(theme === 'dark' ? darkText : lightText);
    } catch (e) {}
  `
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${poppins.variable} bg-white text-slate-900 antialiased`} suppressHydrationWarning>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}

