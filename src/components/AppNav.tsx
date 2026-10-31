"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { TkxBottomNav } from "tekivex-ui";

const PRACTICE = ["/practice", "/review", "/mock", "/progress", "/research", "/roadmap"];

const ITEMS = [
  { href: "/", label: "Learn", match: (p: string) => p === "/" || p.startsWith("/learn"), icon: "M4 6.5 12 3l8 3.5-8 3.5-8-3.5Zm0 5 8 3.5 8-3.5M4 16.5 12 20l8-3.5" },
  { href: "/practice", label: "Practice", match: (p: string) => PRACTICE.some((x) => p.startsWith(x)), icon: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" },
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
      <Link href="/research" className={path.startsWith("/research") ? "active" : ""}>
        Research
      </Link>
      <Link href="/about" className={path.startsWith("/about") ? "active" : ""}>
        How it works
      </Link>
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  const router = useRouter();
  return (
    <div className="tabbar-wrap"><TkxBottomNav
      items={ITEMS.map((it) => ({ id: it.href, label: it.label, icon: <Icon d={it.icon} /> }))}
      activeId={ITEMS.find((it) => it.match(path))?.href}
      onChange={(href) => router.push(href)}
    /></div>
  );
}
