import { getTrackSummaries } from "@/lib/content";
import Link from "next/link";
import TrackGrid from "@/components/TrackGrid";

export default async function Home() {
  const outlines = await getTrackSummaries();
  const lessons = outlines.reduce((n, o) => n + o.modules.reduce((m, x) => m + x.lessons.length, 0), 0);
  return (
    <main className="container">
      <section className="hero">
        <h1>Read. Run. Master.</h1>
        <p>
          Every track below is a complete curriculum: explanations, runnable examples and checked exercises, executed right
          here in your browser. No installs, no tabs, one source of truth.
        </p>
        <div className="hero-stats">
          <span>{outlines.length} tracks</span>
          <span>{lessons} lessons</span>
          <span>Progress saved locally</span>
        </div>
        <p className="hero-cta">
          Not sure where to begin? <Link href="/roadmap">Follow the learning roadmap →</Link>
        </p>
      </section>
      <TrackGrid outlines={outlines} />
    </main>
  );
}
