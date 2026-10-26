import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "LearnHub — read, run, master",
  description: "One place to learn languages, front-end, databases, design, architecture and platform engineering by reading and practicing in the same environment.",
  applicationName: "LearnHub",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  // iOS has no manifest support for these; it reads them from meta tags when added to the Home Screen.
  appleWebApp: { capable: true, title: "LearnHub", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b0d12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      {/* Browser extensions such as Grammarly add attributes to <body> before hydration. */}
      <body suppressHydrationWarning>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-mark">⌘</span> LearnHub
          </Link>
          <nav className="topnav">
            <Link href="/">Tracks</Link>
            <Link href="/roadmap">Roadmap</Link>
            <Link href="/notes">Notes</Link>
            <Link href="/playground/python">Sandbox</Link>
            <Link href="/about">How it works</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
