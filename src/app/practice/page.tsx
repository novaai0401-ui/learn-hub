import type { Metadata } from "next";
import PracticeHub from "@/components/PracticeHub";

export const metadata: Metadata = { title: "Practice · LearnHub" };

export default function Page() {
  return (
    <main className="container">
      <section className="hero">
        <h1>Practice</h1>
        <p>Review, mock rounds and your progress, in one place.</p>
      </section>
      <PracticeHub />
    </main>
  );
}