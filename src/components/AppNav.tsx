"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Learn", match: (p: string) => p === "/" || p.startsWith("/learn"), icon: "M4 6.5 12 3l8 3.5-8 3.5-8-3.5Zm0 5 8 3.5 8-3.5M4 16.5 12 20l8-3.5" },
  { href: "/roadmap", label: "Roadmap", match: (p: string) => p.startsWith("/roadmap"), icon: "M5 19V5m0 0h9l-1.5 3L14 11H5m9 8a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" },
  { href: "/playground/python", label: "Sandbox", match: (p: string) => p.startsWith("/playground"), icon: "m8 8-4 4 4 4m8-8 4 4-4 4M13.5 5l-3 14" },
  { href: "/notes", label: "Notes", match: (p: string) => p.startsWith("/notes"), icon: "M6 3h9l4 4v14H6V3Zm9 0v4h4M9 12h7M9 16h5" },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** Desktop: links in the top bar. Phones: a bottom tab bar within thumb reach. */
export function TopLinks() {
  const path = usePathname();
  return (
    <nav className="topnav" aria-label="Main">
      {ITEMS.map((it) => (
        <Link key={it.href} href={it.href} className={it.match(path) ? "active" : ""}>
          {it.label}
        </Link>
      ))}
      <Link href="/about" className={path.startsWith("/about") ? "active" : ""}>
        How it works
      </Link>
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Main">
      {ITEMS.map((it) => {
        const on = it.match(path);
        return (
          <Link key={it.href} href={it.href} className={`tab ${on ? "tab-on" : ""}`} aria-current={on ? "page" : undefined}>
            <Icon d={it.icon} />
            <span>{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
