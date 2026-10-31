"use client";
import { createContext, useContext, useEffect, useRef } from "react";
import type { RuntimeId } from "@/lib/types";
import { useProgress } from "@/lib/progress";
import { TkxBadge } from "tekivex-ui";
import LessonNotes from "./LessonNotes";

interface LessonContextValue {
  lessonKey: string;
  trackRuntime: RuntimeId;
  /** The lesson's hidden setup code, sent once per page instead of once per cell. */
  setup?: string;
}

const LessonContext = createContext<LessonContextValue | null>(null);
export const useLessonContext = () => useContext(LessonContext);

/**
 * The interactive frame around a server-rendered lesson: records the visit, hosts highlights and notes,
 * and gives code cells the lesson's setup code. Everything inside it (prose, highlighted code) is plain HTML.
 */
export default function LessonShell({
  lessonKey,
  lessonTitle,
  trackTitle,
  trackRuntime,
  setup,
  children,
}: LessonContextValue & { lessonTitle: string; trackTitle: string; children: React.ReactNode }) {
  const articleRef = useRef<HTMLElement>(null);
  const { markVisited } = useProgress();
  useEffect(() => {
    markVisited(lessonKey);
  }, [lessonKey, markVisited]);

  return (
    <LessonContext.Provider value={{ lessonKey, trackRuntime, setup }}>
      <article className="lesson" ref={articleRef}>
        <LessonNotes rootRef={articleRef} lessonKey={lessonKey} lessonTitle={lessonTitle} trackTitle={trackTitle} />
        {children}
      </article>
    </LessonContext.Provider>
  );
}

/** "✓ 2/3 exercises", kept live as exercises are solved. */
export function ExerciseCount({ ids }: { ids: string[] }) {
  const ctx = useLessonContext();
  const { progress } = useProgress();
  if (!ctx || ids.length === 0) return null;
  const solved = ids.filter((id) => progress.passed[`${ctx.lessonKey}#${id}`]).length;
  return (
    <TkxBadge variant={solved === ids.length ? "success" : "info"}>
      ✓ {solved}/{ids.length} exercises
    </TkxBadge>
  );
}
