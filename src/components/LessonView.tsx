// A server component: the lesson's prose, syntax highlighting and read-only code are rendered to HTML at
// build time. Only the parts you interact with (code cells, notes, exercise progress) ship JavaScript.
import Link from "next/link";
import type { Lesson } from "@/lib/types";
import { lessonKey } from "@/lib/keys";
import { highlightCode } from "@/lib/highlight";
import { isEditableLang, runtimeForLang } from "@/runners/registry";
import CodeCell from "./CodeCell";
import LessonShell, { ExerciseCount } from "./LessonShell";
import Markdown from "./Markdown";
import { TkxBadge } from "./ui";

export default function LessonView({ lesson }: { lesson: Lesson }) {
  const lk = lessonKey(lesson.track.id, lesson.module.id, lesson.meta.id);
  const exerciseIds = lesson.segments.flatMap((s) => (s.type === "code" && s.mode === "exercise" && s.id ? [s.id] : []));
  const cellCount = lesson.segments.filter((s) => s.type === "code" && s.mode !== "static").length;

  let anon = 0;
  return (
    <LessonShell lessonKey={lk} lessonTitle={lesson.meta.title} trackTitle={lesson.track.title} trackRuntime={lesson.track.runtime} setup={lesson.setup}>
      <div className="reading-progress" aria-hidden />
      <header className="lesson-head">
        <div className="crumbs">
          <Link href={`/learn/${lesson.track.id}`}>{lesson.track.title}</Link>
          <span className="crumb-sep">›</span>
          <span>{lesson.module.title}</span>
        </div>
        <h1>{lesson.meta.title}</h1>
        {lesson.meta.description && <p className="lede">{lesson.meta.description}</p>}
        <div className="lesson-meta">
          <TkxBadge>⏱ {lesson.meta.minutes} min</TkxBadge>
          {cellCount > 0 && <TkxBadge>▶ {cellCount} runnable</TkxBadge>}
          <ExerciseCount ids={exerciseIds} />
        </div>
        {lesson.meta.objectives.length > 0 && (
          <div className="objectives">
            <div className="objectives-title">You will learn</div>
            <ul>
              {lesson.meta.objectives.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </div>
        )}
      </header>

      {lesson.segments.map((seg, i) => {
        if (seg.type === "markdown") return <Markdown key={i} content={seg.content} />;
        const runtime = seg.runtime ?? runtimeForLang(seg.lang, lesson.track.runtime);
        const editable = seg.mode === "static" && isEditableLang(seg.lang);
        const html = highlightCode(seg.code, seg.lang);
        if (seg.mode === "static" && !editable) {
          return (
            <div className="cell-static-wrap" key={i}>
              <pre className="cell-static">
                <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />
              </pre>
            </div>
          );
        }
        const id = seg.id ?? `cell${anon++}`;
        return (
          <CodeCell
            key={i}
            runtime={runtime}
            lang={seg.lang}
            initialCode={seg.code}
            highlightedHtml={html}
            mode={seg.mode === "exercise" ? "exercise" : seg.mode === "run" ? "run" : "static"}
            storageKey={`${lk}#${id}`}
            expected={seg.id ? lesson.expectations[seg.id] : undefined}
            solution={seg.id ? lesson.solutions[seg.id] : undefined}
            editable={editable}
          />
        );
      })}

      <nav className="lesson-nav">
        {lesson.prev ? (
          <Link href={`/learn/${lesson.prev.trackId}/${lesson.prev.moduleId}/${lesson.prev.lessonId}`} className="nav-card nav-prev">
            <span className="nav-label">← Previous</span>
            <span className="nav-title">{lesson.prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {lesson.next ? (
          <Link href={`/learn/${lesson.next.trackId}/${lesson.next.moduleId}/${lesson.next.lessonId}`} className="nav-card nav-next">
            <span className="nav-label">Next →</span>
            <span className="nav-title">{lesson.next.title}</span>
          </Link>
        ) : (
          <Link href={`/learn/${lesson.track.id}`} className="nav-card nav-next">
            <span className="nav-label">Done →</span>
            <span className="nav-title">Back to the track</span>
          </Link>
        )}
      </nav>
    </LessonShell>
  );
}
