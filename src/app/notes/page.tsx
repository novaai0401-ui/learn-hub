import type { Metadata } from "next";
import NotesView from "@/components/NotesView";

export const metadata: Metadata = { title: "My notes · LearnHub" };

export default function NotesPage() {
  return (
    <main className="container">
      <section className="hero">
        <h1>My notes</h1>
        <p>
          Every highlight, underline and note you made, grouped by track and lesson. Click a highlight to jump back to it in the
          lesson.{" "}
          {process.env.NEXT_PUBLIC_LEARNHUB_STATIC === "1" ? (
            <>Notes are saved on this device. Use Export to keep a copy.</>
          ) : (
            <>
              Notes are saved in <code>notes/notes.json</code> in the project, so every browser on this computer sees them.
            </>
          )}
        </p>
      </section>
      <NotesView />
    </main>
  );
}
