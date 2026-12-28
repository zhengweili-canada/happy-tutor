import type { Metadata, Viewport } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import "./themes.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ThemeScene } from "@/components/ThemeScene";
import { themeScript } from "@/lib/theme-script";

export const metadata: Metadata = {
  title: "Happy Tutor",
  description: "A friendly AI tutor for kids that learns from your own school documents.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fffaf0",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The scripts below change <html> before React starts, which it would report as a mismatch
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* The visitor's saved theme, set before the page is painted (lib/theme-script.ts) */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* The app has a dark mode of its own: asks the Dark Reader extension to leave its colors alone */}
        <meta name="darkreader-lock" />
      </head>
      <body>
        <ThemeProvider>
          <ThemeScene />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
