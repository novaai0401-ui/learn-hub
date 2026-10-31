"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TkxCard } from "tekivex-ui";
import { dueCount, readSrs } from "@/lib/srs";

export default function PracticeHub() {
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => setDue(dueCount(readSrs(), Date.now())), []);
  const links = [
    { href: "/review", title: "Daily review", text: due ? `${due} cards due` : "Spaced repetition on interview questions" },
    { href: "/mock", title: "Mock interview", text: "A timed round of mixed questions" },
    { href: "/progress", title: "Progress", text: "Completion, streak, weak topics, what to study next" },
    { href: "/research", title: "Research feed", text: "Latest AI papers and releases" },
    { href: "/roadmap", title: "Roadmap", text: "The suggested order through every track" },
  ];
  return (
    <div className="grid">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="track-link">
          <TkxCard className="track-card" variant="glass" isHoverable padding="md">
            <div className="track-card-head">
              <h3>{l.title}</h3>
            </div>
            <p>{l.text}</p>
          </TkxCard>
        </Link>
      ))}
    </div>
  );
}
