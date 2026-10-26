import type { Metadata } from "next";
import { getTrackSummaries } from "@/lib/content";
import { getRoadmap } from "@/lib/roadmap";
import RoadmapView from "@/components/RoadmapView";

export const metadata: Metadata = { title: "Learning roadmap · LearnHub" };

export default async function RoadmapPage() {
  const [roadmap, outlines] = await Promise.all([getRoadmap(), getTrackSummaries()]);
  return (
    <main className="container">
      <section className="hero">
        <h1>{roadmap.title}</h1>
        <p>{roadmap.intro}</p>
      </section>
      <RoadmapView roadmap={roadmap} outlines={outlines} />
    </main>
  );
}
