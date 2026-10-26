import Link from "next/link";
import { notFound } from "next/navigation";
import { getTrackOutline, getTracks } from "@/lib/content";
import { RUNTIME_LABELS } from "@/runners/registry";

export async function generateStaticParams() {
  return (await getTracks()).map((t) => ({ track: t.id }));
}

export default async function TrackPage({ params }: { params: Promise<{ track: string }> }) {
  const { track } = await params;
  const outline = await getTrackOutline(track);
  if (!outline) notFound();
  const t = outline.track;
  const total = outline.modules.reduce((n, m) => n + m.lessons.length, 0);
  const minutes = outline.modules.reduce((n, m) => n + m.lessons.reduce((x, l) => x + l.minutes, 0), 0);
  return (
    <main className="container">
      <div className="crumbs">
        <Link href="/">Home</Link> / <span>{t.title}</span>
      </div>
      <section className={`track-hero accent-${t.accent}`}>
        <h1>{t.title}</h1>
        <p className="lede">{t.description}</p>
        <div className="lesson-meta">
          <span>{outline.modules.length} modules</span>
          <span>{total} lessons</span>
          <span>~{Math.round(minutes / 60)} h</span>
          <span>Runtime: {RUNTIME_LABELS[t.runtime]}</span>
          <Link href={`/playground/${t.runtime}`} className="pill-link">
            Open {t.kind === "database" ? "console" : "scratchpad"}
          </Link>
        </div>
      </section>
      <ol className="module-list">
        {outline.modules.map((m, i) => (
          <li key={m.meta.id} className="module">
            <div className="module-head">
              <span className="module-num">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2>{m.meta.title}</h2>
                <p>{m.meta.description}</p>
              </div>
            </div>
            <ul className="lesson-list">
              {m.lessons.map((l) => (
                <li key={l.id}>
                  <Link href={`/learn/${t.id}/${m.meta.id}/${l.id}`}>
                    <span className="lesson-list-title">{l.title}</span>
                    <span className="lesson-list-desc">{l.description}</span>
                    <span className="lesson-list-min">{l.minutes} min</span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </main>
  );
}
