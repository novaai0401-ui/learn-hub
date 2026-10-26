import { notFound } from "next/navigation";
import { getAllLessonParams, getLesson, getTrackOutline } from "@/lib/content";
import LessonView from "@/components/LessonView";
import Sidebar from "@/components/Sidebar";

export async function generateStaticParams() {
  return getAllLessonParams();
}

export async function generateMetadata({ params }: { params: Promise<{ track: string; module: string; lesson: string }> }) {
  const { track, module, lesson } = await params;
  const l = await getLesson(track, module, lesson);
  return { title: l ? `${l.meta.title} · ${l.track.title} · LearnHub` : "LearnHub" };
}

export default async function LessonPage({ params }: { params: Promise<{ track: string; module: string; lesson: string }> }) {
  const { track, module, lesson } = await params;
  const [data, outline] = await Promise.all([getLesson(track, module, lesson), getTrackOutline(track)]);
  if (!data || !outline) notFound();
  return (
    <div className="lesson-layout">
      <Sidebar outline={outline} />
      <main className="lesson-main">
        <LessonView lesson={data} />
      </main>
    </div>
  );
}
