"use client";
import { useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import type { Lesson } from "@/lib/types";
import { lessonKey, useProgress } from "@/lib/progress";
import { isEditableLang, runtimeForLang } from "@/runners/registry";
import CodeCell from "./CodeCell";
import LessonNotes from "./LessonNotes";
import Markdown from "./Markdown";

export default function LessonView({ lesson }: { lesson: Lesson }) {
  const { progress, markPassed, markVisited } = useProgress();
  const lk = lessonKey(lesson.track.id, lesson.module.id, lesson.meta.id);
  const articleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    markVisited(lk);
  }, [lk, markVisited]);

  const exerciseIds = lesson.segments.filter((s) => s.type === "code" && s.mode === "exercise" && s.id).map((s) => (s.type === "code" ? s.id! : ""));
  const solved = exerciseIds.filter((id) => progress.passed[`${lk}#${id}`]).length;

  const onPass = useCallback((id: string) => markPassed(`${lk}#${id}`), [lk, markPassed]);

  let anon = 0;
  return (
    <article className="lesson" ref={articleRef}>
      <LessonNotes rootRef={articleRef} lessonKey={lk} lessonTitle={lesson.meta.title} trackTitle={lesson.track.title} />
      <header className="lesson-head">
        <div className="crumbs">
          <Link href="/">Home</Link> / <Link href={`/learn/${lesson.track.id}`}>{lesson.track.title}</Link> / <span>{lesson.module.title}</span>
        </div>
        <h1>{lesson.meta.title}</h1>
        {lesson.meta.description && <p className="lede">{lesson.meta.description}</p>}
        <div className="lesson-meta">
          <span>⏱ {lesson.meta.minutes} min</span>
          {exerciseIds.length > 0 && (
            <span className={solved === exerciseIds.length ? "ok" : ""}>
              ✓ {solved}/{exerciseIds.length} exercises
            </span>
          )}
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
        const id = seg.id ?? `cell${anon++}`;
        const key = `${lk}#${id}`;
        return (
          <CodeCell
            key={i}
            runtime={runtime}
            lang={seg.lang}
            initialCode={seg.code}
            mode={seg.mode === "exercise" ? "exercise" : seg.mode === "run" ? "run" : "static"}
            storageKey={key}
            setup={runtime === lesson.track.runtime ? lesson.setup : undefined}
            expected={seg.id ? lesson.expectations[seg.id] : undefined}
            solution={seg.id ? lesson.solutions[seg.id] : undefined}
            passed={!!progress.passed[key]}
            onPass={seg.id ? () => onPass(seg.id!) : undefined}
            editable={seg.mode === "static" && isEditableLang(seg.lang)}
          />
        );
      })}

      <nav className="lesson-nav">
        {lesson.prev ? (
          <Link href={`/learn/${lesson.prev.trackId}/${lesson.prev.moduleId}/${lesson.prev.lessonId}`} className="nav-prev">
            ← {lesson.prev.title}
          </Link>
        ) : (
          <span />
        )}
        {lesson.next ? (
          <Link href={`/learn/${lesson.next.trackId}/${lesson.next.moduleId}/${lesson.next.lessonId}`} className="nav-next">
            {lesson.next.title} →
          </Link>
        ) : (
          <Link href={`/learn/${lesson.track.id}`} className="nav-next">
            Back to track →
          </Link>
        )}
      </nav>
    </article>
  );
}
