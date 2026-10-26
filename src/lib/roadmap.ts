import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

export interface RoadmapStep {
  track: string;
  focus: string;
}

export interface RoadmapPhase {
  id: string;
  title: string;
  weeks: string;
  goal: string;
  steps: RoadmapStep[];
  exit: string;
}

export interface Roadmap {
  title: string;
  intro: string;
  habits: { track: string | null; text: string }[];
  phases: RoadmapPhase[];
}

export async function getRoadmap(): Promise<Roadmap> {
  return JSON.parse(await fs.readFile(path.join(process.cwd(), "content", "roadmap.json"), "utf8")) as Roadmap;
}
