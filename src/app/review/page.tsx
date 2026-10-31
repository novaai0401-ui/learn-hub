import type { Metadata } from "next";
import ReviewView from "@/components/ReviewView";

export const metadata: Metadata = { title: "Daily review · LearnHub" };

export default function Page() {
  return (
    <main className="container">
      <section className="hero">
        <h1>Daily review</h1>
        <p>Flashcards from every lesson&apos;s interview check, scheduled so you see each one just before you forget it.</p>
      </section>
      <ReviewView />
    </main>
  );
}