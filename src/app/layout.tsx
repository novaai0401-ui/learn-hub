import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "LearnHub — read, run, master",
  description: "One place to learn languages, front-end, databases, design, architecture and platform engineering by reading and practicing in the same environment.",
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
            <Link href="/playground/python">Playground</Link>
            <Link href="/about">How it works</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
