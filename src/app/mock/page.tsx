import type { Metadata } from "next";
import MockView from "@/components/MockView";

export const metadata: Metadata = { title: "Mock interview · LearnHub" };

export default function Page() {
  return (
    <main className="container">
      <section className="hero">
        <h1>Mock interview</h1>
        <p>Mixed questions against the clock. Answer out loud, reveal the model answer, score yourself.</p>
      </section>
      <MockView />
    </main>
  );
}