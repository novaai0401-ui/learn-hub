// Small checks for the pure logic behind review, mock, search and the research feed: npx tsx scripts/test-features.ts
import assert from "node:assert/strict";
import fs from "node:fs";
import { pickQuestions, scoreRound, type MockQuestion } from "../src/lib/mock";
import { extractHeadings, extractQA } from "../src/lib/qa";
import { decodeEntities, parseArxiv, parseGithub, parseHuggingFace, parseSource, safeHttps } from "../src/lib/researchParse";
import { RESEARCH_SOURCES } from "../src/lib/researchSources";
import { searchLessons } from "../src/lib/search";
import { DAY, schedule, type CardState } from "../src/lib/srs";
import { nextStudy, streak, weakTopics } from "../src/lib/stats";

const live = process.argv.includes("--live");
const meta = { topic: "T", track: "py", lesson: "m/l" };
const src = (id: string) => RESEARCH_SOURCES.find((s) => s.id === id)!;

// scheduler
const t0 = 1_000_000_000_000;
let c = schedule(undefined, "good", t0, meta);
assert.equal(c.interval, 1);
assert.equal(c.due, t0 + DAY);
c = schedule(c, "good", t0, meta);
assert.equal(c.interval, 6);
c = schedule(c, "good", t0, meta);
assert.equal(c.interval, 15);
const lapsed = schedule(c, "again", t0, meta);
assert.equal(lapsed.reps, 0);
assert.equal(lapsed.lapses, 1);
assert.ok(lapsed.due - t0 < DAY);
assert.ok(Math.abs(lapsed.ease - 2.3) < 1e-9);
assert.equal(schedule(c, "hard", t0, meta).interval, 18);
assert.equal(schedule(undefined, "easy", t0, meta).interval, 4);
assert.equal(schedule(undefined, "again", t0, meta).lapses, 0);
let low: CardState | undefined;
for (let i = 0; i < 12; i++) low = schedule(low, "again", t0, meta);
assert.equal(low!.ease, 1.3);

// qa + headings
const md = "## Why\ntext\n### Deep `dive`\n## Interview check\n\n**Q: One?**\n\n> first\n> second\n\n**Q2: Two?**\n> b\n\n**Q: No answer?**\n\n## After\n**Q: outside**\n> no";
assert.deepEqual(extractQA(md), [{ q: "One?", a: "first\nsecond" }, { q: "Two?", a: "b" }]);
assert.deepEqual(extractQA("no section"), []);
assert.deepEqual(extractHeadings(md), ["Why", "Deep dive", "After"]);

assert.deepEqual(extractQA("## Interview check\n\n- **What is `x`?**\n  > An x.\n  > More.\n- **Next?**\n  > Yes."), [{ q: "What is `x`?", a: "An x.\nMore." }, { q: "Next?", a: "Yes." }]);

// mock
const q = (track: string, n: number): MockQuestion[] => Array.from({ length: n }, (_, i) => ({ id: `${track}${i}`, l: `m/${i}`, lt: `L${i}`, q: "q", a: "a", track, trackTitle: track }));
const picked = pickQuestions([q("a", 100), q("b", 3)], 6);
assert.equal(picked.length, 6);
assert.equal(picked.filter((p) => p.track === "b").length, 3);
assert.equal(pickQuestions([q("a", 2)], 5).length, 2);
const r = scoreRound(picked.slice(0, 4), [1, 0.5, 0, null], ["a"], 60, t0);
assert.equal(r.score, 38);
assert.equal(r.weak.length, 3);
assert.equal(r.weak[0].lost, 1);

// search
const idx = { tracks: [["py", "Python"], ["js", "JavaScript"]] as [string, string][], lessons: [
  [0, "m/a", "Closures in depth", "about scope", "Cells"],
  [1, "m/b", "Scope", "closures appear here", "Closures and loops"],
] as [number, string, string, string, string][] };
assert.equal(searchLessons(idx, "closures")[0].href, "/learn/py/m/a");
assert.equal(searchLessons(idx, "closures loops").length, 1);
assert.equal(searchLessons(idx, "   ").length, 0);

// research parsers: hostile input
assert.equal(safeHttps("javascript:alert(1)"), null);
assert.equal(safeHttps("http://github.com/x"), null);
assert.equal(safeHttps("https://evil.example/x", ["github.com"]), null);
assert.equal(safeHttps("https://u:p@github.com/"), null);
assert.equal(decodeEntities("&amp;lt;b&#x3e;"), "&lt;b>");
const atom = `<feed xmlns="x"><entry><id>http://arxiv.org/abs/2610.40655v1</id><title>A &amp; B
 <script>x</script></title><summary>S</summary><published>2026-10-29T17:59:53Z</published><author><name>N</name></author><category term="cs.AI" scheme="s"/></entry></feed>`;
const [a] = parseArxiv(atom, src("arxiv"));
assert.equal(a.url, "https://arxiv.org/abs/2610.40655");
assert.equal(a.title, "A & B <script>x</script>");
assert.deepEqual(a.tags, ["cs.AI"]);
assert.throws(() => parseArxiv("<html>busy</html>", src("arxiv")));
assert.throws(() => parseArxiv(`<feed><entry><id>http://arxiv.org/api/errors#x</id><summary>bad</summary></entry></feed>`, src("arxiv")), /bad/);
assert.equal(parseHuggingFace(JSON.stringify([{ title: "x", paper: { id: "../../evil" } }]), src("hf")).length, 0);
assert.throws(() => parseHuggingFace(`{"error":"x"}`, src("hf")));
const gh = parseGithub(JSON.stringify([{ tag_name: "1", html_url: "javascript:alert(1)" }, { tag_name: "2", html_url: "https://github.com/a/b/releases/tag/2", draft: true }, { tag_name: "3", html_url: "https://github.com/a/b/releases/tag/3", published_at: "2026-10-30T22:23:43Z" }]), src("gh-pytorch"));
assert.equal(gh.length, 1);
assert.throws(() => parseGithub(`{"message":"rate limit"}`, src("gh-pytorch")));

// stats
const today = new Date(2026, 9, 31, 12).getTime();
assert.equal(streak([today, today - DAY, today - 2 * DAY, today - 5 * DAY], today), 3);
assert.equal(streak([today - DAY], today), 1);
assert.equal(streak([today - 3 * DAY], today), 0);
const weak = weakTopics({ x: { ...c, lapses: 2, ease: 2 } }, [{ at: 0, tracks: [], total: 1, score: 0, seconds: 1, weak: [{ topic: "T", track: "py", lesson: "m/l", lost: 1 }] }]);
assert.equal(weak.length, 1);
assert.equal(weak[0].from, "review + mock");
const plan = nextStudy([{ track: "none", focus: "", phase: "" }, { track: "a", focus: "f", phase: "p" }, { track: "b", focus: "", phase: "" }], [
  { id: "a", title: "A", lessons: [{ key: "a/m/1", title: "1" }] },
  { id: "b", title: "B", lessons: [{ key: "b/m/1", title: "1" }, { key: "b/m/2", title: "2" }] },
], { "a/m/1": 1, "b/m/1": 1 });
assert.equal(plan?.lesson.key, "b/m/2");

// The Android allowlist must match the TypeScript one.
const java = fs.readFileSync("android/app/src/main/java/com/learnhub/app/MainActivity.java", "utf8");
const pairs = [...java.matchAll(/\{"([\w-]+)", "(https:[^"]+)"\}/g)].map((m) => [m[1], m[2]]);
assert.deepEqual(pairs, RESEARCH_SOURCES.map((s) => [s.id, s.url]));
for (const s of RESEARCH_SOURCES) assert.ok(s.url.startsWith("https://"));

console.log("unit checks passed");

(async () => {
  if (!live) return;
  for (const s of RESEARCH_SOURCES) {
    const res = await fetch(s.url, { headers: { "User-Agent": "LearnHub/1.0 (personal study app; research feed)" }, redirect: "error" });
    const body = await res.text();
    const items = parseSource(s, body);
    assert.ok(items.length > 0, s.id);
    assert.ok(items.every((i) => i.title && i.date && safeHttps(i.url)), s.id);
    console.log(`${s.id}: HTTP ${res.status}, ${(body.length / 1024).toFixed(0)} KB, ${items.length} items; first: ${items[0].title.slice(0, 60)}`);
  }
})();
