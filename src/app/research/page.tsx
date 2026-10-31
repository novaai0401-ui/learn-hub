import type { Metadata } from "next";
import ResearchFeed from "@/components/ResearchFeed";

export const metadata: Metadata = { title: "Research feed · LearnHub" };

export default function Page() {
  return (
    <main className="container">
      <section className="hero">
        <h1>Research feed</h1>
        <p>Latest from arXiv, Hugging Face Daily Papers and key GitHub releases.</p>
      </section>
      <ResearchFeed />
    </main>
  );
}