/** Shared types for the LearnHub content model and runtime layer. */

export type RuntimeId =
  | "python"
  | "javascript"
  | "typescript"
  | "java"
  | "sqlite"
  | "mysql"
  | "postgres"
  | "mongo"
  | "redis"
  /** TSX/JSX, HTML and CSS rendered in a sandboxed frame. */
  | "preview"
  /** bash, Dockerfile and Kubernetes YAML executed on the learner's own machine. */
  | "shell";

export type TrackKind = "foundations" | "language" | "frontend" | "framework" | "database" | "platform" | "tooling" | "ai" | "career";

export interface TrackMeta {
  id: string;
  title: string;
  kind: TrackKind;
  runtime: RuntimeId;
  description: string;
  order: number;
  accent: string; // tailwind color token such as "amber"
}

export interface ModuleMeta {
  id: string;
  title: string;
  description: string;
}

export interface LessonMeta {
  id: string;
  title: string;
  description: string;
  minutes: number;
  objectives: string[];
}

/** A lesson is split into alternating markdown and runnable "cells". */
export type CellMode = "run" | "exercise" | "setup" | "solution" | "expect" | "static";

export interface CodeCell {
  type: "code";
  mode: CellMode;
  lang: string;
  code: string;
  /** Exercise id linking exercise, solution and expect blocks. */
  id?: string;
  /** Explicit runtime override (e.g. a TS lesson running JS). */
  runtime?: RuntimeId;
}

export interface MarkdownSegment {
  type: "markdown";
  content: string;
}

export type LessonSegment = MarkdownSegment | CodeCell;

export interface Lesson {
  track: TrackMeta;
  module: ModuleMeta;
  meta: LessonMeta;
  segments: LessonSegment[];
  /** Setup code (seed data) executed before each run in this lesson. */
  setup?: string;
  /** Exercise id -> expected normalized output. */
  expectations: Record<string, string>;
  /** Exercise id -> reference solution. */
  solutions: Record<string, string>;
  prev?: LessonRef;
  next?: LessonRef;
}

export interface LessonRef {
  trackId: string;
  moduleId: string;
  lessonId: string;
  title: string;
}

export interface TrackOutline {
  track: TrackMeta;
  modules: Array<{ meta: ModuleMeta; lessons: LessonMeta[] }>;
}

/** Output of a runner. Every runner reduces its result to text + optional tables. */
export interface ResultTable {
  columns: string[];
  rows: unknown[][];
  title?: string;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  tables: ResultTable[];
  durationMs: number;
  /** Normalized text used for exercise checking. */
  normalized: string;
  /** For the preview runtime: a full HTML document shown in a sandboxed iframe. */
  previewHtml?: string;
}

export interface Runner {
  id: RuntimeId;
  label: string;
  /** Human readable note about how execution works (shown in UI). */
  note: string;
  /** Load wasm / workers. Idempotent. */
  init(onStatus?: (msg: string) => void): Promise<void>;
  /** Execute code. `setup` runs first (DB seeds) against a fresh state when provided. */
  run(code: string, opts?: { setup?: string; lang?: string; key?: string }): Promise<RunResult>;
  /** Drop all state (tables, variables). */
  reset(): Promise<void>;
}
