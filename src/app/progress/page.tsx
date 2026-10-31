import type { Metadata } from "next";
import ProgressDashboard from "@/components/ProgressDashboard";
import { getAllOutlines } from "@/lib/content";
import { lessonKey } from "@/lib/keys";
import { getRoadmap } from "@/lib/roadmap";

export const metadata: Metadata = { title: "Progress · LearnHub" };

export default async function ProgressPage() {
  const [outlines, roadmap] = await Promise.all([getAllOutlines(), getRoadmap()]);
  const tracks = outlines.map((o) => ({
    id: o.track.id,
    title: o.track.title,
    lessons: o.modules.flatMap((m) => m.lessons.map((l) => ({ key: lessonKey(o.track.id, m.meta.id, l.id), title: l.title }))),
  }));
  const steps = roadmap.phases.flatMap((p) => p.steps.map((s) => ({ track: s.track, focus: s.focus, phase: p.title })));
  return (
    <main className="container">
      <section className="hero">
        <h1>Progress</h1>
        <p>Everything here is computed from this device&apos;s local data.</p>
      </section>
      <ProgressDashboard tracks={tracks} steps={steps} />
    </main>
  );
}