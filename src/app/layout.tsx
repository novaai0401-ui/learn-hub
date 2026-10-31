import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { TabBar, TopLinks } from "@/components/AppNav";
import { SearchButton } from "@/components/SearchButton";
import { UiProvider } from "@/components/ui";
import "tekivex-ui/styles";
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
  themeColor: "#05070d",
  width: "device-width",
  initialScale: 1,
  // Lets the layout use the safe areas around notches and the gesture bar (env(safe-area-inset-*)).
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      {/* Browser extensions such as Grammarly add attributes to <body> before hydration. */}
      <body suppressHydrationWarning>
        <UiProvider>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden />
            LearnHub
          </Link>
          <TopLinks />
          <SearchButton />
        </header>
        {children}
        <TabBar />
        </UiProvider>
      </body>
    </html>
  );
}
