// End-to-end check of the debug APK on an emulator: drives the real WebView over the Chrome DevTools Protocol.
// Needs adb on PATH, a booted device with the debug APK installed, and Node 22+ (global WebSocket).
// Prints PASS/FAIL per check and exits nonzero if any check failed.
import { execFileSync } from "node:child_process";

const PKG = "com.learnhub.app";
const PORT = 9222;
const ORIGIN = "https://appassets.androidplatform.net";
const LESSON = "/learn/python/01-basics-and-data-model/01-hello-python-and-print/";

const adb = (...args) => execFileSync("adb", args, { encoding: "utf8" }).trim();
const adbRaw = (...args) => execFileSync("adb", args, { maxBuffer: 64e6, timeout: 60_000 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(what, fn, ms = 20_000) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    if (Date.now() > end) throw new Error(`timed out: ${what}${last instanceof Error ? ` (${last.message})` : ""}`);
    await wait(250);
  }
}

class Page {
  next = 1;
  pending = new Map();
  errors = [];

  static async connect() {
    const page = new Page();
    const target = await until(
      "WebView devtools target",
      async () => {
        const pid = adb("shell", "pidof", PKG).split(/\s+/)[0];
        if (!pid) return null;
        adb("forward", `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
        return list.find((t) => t.type === "page" && t.url.startsWith(ORIGIN));
      },
      60_000,
    );
    page.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      page.ws.onopen = res;
      page.ws.onerror = () => rej(new Error("devtools socket failed"));
    });
    page.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === "Runtime.exceptionThrown") page.errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      const p = m.id && page.pending.get(m.id);
      if (!p) return;
      page.pending.delete(m.id);
      if (m.error) p.rej(new Error(m.error.message));
      else p.res(m.result);
    };
    await page.send("Runtime.enable");
    await page.send("Page.enable");
    return page;
  }

  send(method, params = {}) {
    const id = this.next++;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.delete(id)) rej(new Error(`${method} got no answer`));
      }, 60_000);
    });
  }

  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression: `(async()=>{${HELPERS}\n${expression}})()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  /** A real tap from the system input queue, so it counts as a user gesture. */
  async tap(selector) {
    const r = await this.eval(`const e=(${selector});if(!e)return null;e.scrollIntoView({block:'center'});await sleep(300);const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,dpr:devicePixelRatio,vh:innerHeight}`);
    assert(r, `nothing to tap: ${selector}`);
    // The WebView fills the window below the status bar.
    const screenH = Number(/x(\d+)/.exec(adb("shell", "wm", "size"))[1]);
    const top = screenH - r.vh * r.dpr;
    await this.eval(`window.__tap=[];addEventListener('pointerdown',(e)=>__tap.push('down '+e.clientX+','+e.clientY+' '+e.target.tagName+'.'+e.target.className),true);addEventListener('click',(e)=>__tap.push('click '+e.isTrusted+' '+e.target.tagName),true)`);
    adb("shell", "input", "tap", String(Math.round(r.x * r.dpr)), String(Math.round(top + r.y * r.dpr)));
    await wait(1500);
    console.log(`DIAG tap ${JSON.stringify(r)} top=${top} seen=${await this.eval("return JSON.stringify(window.__tap??'navigated')")} ${screenState()}`);
  }

  /** Waits for a value from a page expression, surviving navigations. */
  until(what, expression, ms) {
    return until(what, () => this.eval(expression), ms);
  }

  async go(path, ready = "document.querySelector('h1')") {
    await this.send("Page.navigate", { url: ORIGIN + path });
    await this.until(`${path} loaded`, `return location.pathname===${JSON.stringify(path)} && document.readyState==='complete' && !!(${ready})`, 30_000);
    await wait(500);
  }

  async reload() {
    const path = await this.eval("return location.pathname");
    await this.send("Page.reload");
    await wait(500);
    await this.until("reload", `return location.pathname===${JSON.stringify(path)} && document.readyState==='complete' && !!document.querySelector('h1')`, 30_000);
    await wait(800);
  }

  close() {
    this.ws.close();
  }
}

const HELPERS = `
const sleep=(ms)=>new Promise((r)=>setTimeout(r,ms));
const btn=(t)=>[...document.querySelectorAll('button')].find((b)=>b.innerText.trim()===t);
const text=(s)=>document.querySelector(s)?.innerText??'';
`;

const results = [];
async function check(name, fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      const info = await fn();
      results.push(true);
      console.log(`PASS ${name}${attempt > 1 ? " (after RETRY)" : ""}${info ? `: ${info}` : ""}`);
      return;
    } catch (e) {
      if (attempt >= 2) {
        results.push(false);
        console.log(`FAIL ${name}: ${e.message}`);
        return;
      }
      console.log(`RETRY ${name}: ${e.message}`);
      deviceLog(`RETRY ${name}`);
      try {
        page.close();
      } catch {}
      page = await Page.connect();
    }
  }
}
function assert(ok, msg) {
  if (!ok) throw new Error(msg);
}

/** Decodes a raw screencap and counts the colours on screen: a blank page has one or two. */
function screenColours() {
  const b = adbRaw("exec-out", "screencap");
  const seen = new Set();
  for (let i = 16; i + 3 < b.length; i += 4 * 7) seen.add(b.readUInt32LE(i));
  return seen.size;
}

/** Everything that explains a hang or crash: ANRs, fatal exceptions, renderer deaths, low memory kills. */
function deviceLog(title) {
  console.log(`--- device log: ${title}`);
  try {
    const log = adbRaw("logcat", "-d", "-b", "main,system,crash", "-v", "time").toString();
    const hits = log.split("\n").filter((l) => /\bANR\b|FATAL|lowmemorykiller|Force finishing|has died|renderer|Render process|LearnHub|Slow operation|Skipped \d+ frames|\/chromium|cr_/i.test(l) && !/GL|EGL|gralloc/.test(l));
    console.log(hits.filter((l) => !/AppsFilter/.test(l)).slice(-60).join("\n").slice(-5000));
    const am = log.split("\n").filter((l) => !/freezing|unfroze/.test(l)).filter((l) => /(ActivityManager|ActivityTaskManager|WindowManager|am_|Zygote|\bAndroidRuntime|DEBUG)\s*\(/.test(l) || (/learnhub/i.test(l) && !/AppsFilter/.test(l)));
    console.log(`--- system log\n${am.slice(-50).join("\n").slice(-7000)}`);
    console.log(`--- ps\n${adb("shell", "ps", "-A", "-o", "PID,RSS,NAME").split("\n").filter((l) => /learnhub|webview|system_server|sandboxed/.test(l)).join("\n")}`);
    console.log(adb("shell", "dumpsys", "meminfo", PKG).split("\n").filter((l) => /TOTAL PSS|Native Heap:/.test(l)).join("\n"));
    console.log(adb("shell", "cat", "/proc/meminfo").split("\n").slice(0, 3).join(" "));
  } catch (e) {
    console.log(`device log unavailable: ${e.message}`);
  }
}
process.on("uncaughtException", (e) => {
  console.log(`ABORT ${e.stack}`);
  deviceLog("abort");
  process.exit(1);
});
process.on("unhandledRejection", (e) => {
  console.log(`ABORT ${e?.stack ?? e}`);
  deviceLog("abort");
  process.exit(1);
});

/** Who owns the screen, the window frame, and what is drawn: for a zero sized WebView. */
function screenState() {
  const win = adb("shell", "dumpsys", "window").split("\n").filter((l) => /mCurrentFocus|mFocusedApp|mInsetsSourceProviders|navigationBars|statusBars|mStableInsets/.test(l)).slice(0, 8).join(" ").replace(/\s+/g, " ");
  const act = adb("shell", "dumpsys", "activity", "activities").split("\n").filter((l) => /topResumedActivity|ResumedActivity:/.test(l)).join(" ").replace(/\s+/g, " ");
  let wins = "";
  try {
    wins = adb("shell", "dumpsys", "window", "windows").split("\n").filter((l) => /Window #|mFrame=|mHasSurface|mViewVisibility/.test(l) && /learnhub|mFrame|Application/i.test(l)).slice(0, 14).join(" | ").replace(/\s+/g, " ");
  } catch {}
  return `${win} :: ${act} :: ${wins}`.slice(0, 1800);
}

/** The app's main thread, whose stall leaves the WebView unmeasured while its renderer keeps answering. */
function mainThreadStack() {
  try {
    const pid = adb("shell", "pidof", PKG).split(/\s+/)[0];
    const dump = execFileSync("adb", ["shell", "debuggerd", "-j", pid], { encoding: "utf8", timeout: 40_000, maxBuffer: 64e6 });
    const at = dump.indexOf('"main"');
    console.log(`--- main thread of ${pid}\n${dump.slice(at, at + 2500)}`);
  } catch (e) {
    console.log(`main thread stack unavailable: ${e.message.slice(0, 200)}`);
  }
}

function launch() {
  console.log(`DIAG launch ${adb("shell", "am", "start", "-W", "-n", `${PKG}/.MainActivity`).replace(/\s+/g, " ")}`);
}

try {
  adb("root");
  await wait(3000);
  adb("wait-for-device");
} catch {}
adb("shell", "pm", "clear", PKG);
launch();
let page = await Page.connect();
const noteText = `e2e note ${Date.now()}`;

await check("home has styled CSS", async () => {
  await page.until("home", "return document.readyState==='complete' && !!document.querySelector('.tabbar-wrap button')", 30_000);
  const css = await page.eval(`const s=getComputedStyle(document.body);return {bg:s.backgroundColor,img:s.backgroundImage,font:s.fontFamily,sheets:document.styleSheets.length}`);
  assert(css.sheets > 0, "no stylesheets");
  assert(css.bg !== "rgba(0, 0, 0, 0)" || css.img !== "none", `unstyled background ${css.bg}`);
  assert(!/^"?Times/.test(css.font), `default font ${css.font}`);
  return `background ${css.bg}`;
});

await check("lesson page", async () => {
  await page.go(LESSON);
  // Diagnostic, reported whatever happens: is the off-screen body missing or only skipped by content-visibility?
  const d = await page.eval(`const p=document.querySelector('.prose-lh');const r=p?.getBoundingClientRect();return {h1:text('h1'),inner:text('.prose-lh').length,content:p?.textContent.length??-1,top:r?Math.round(r.top):null,vh:innerHeight,scroll:scrollY}`);
  console.log(`DIAG lesson before scroll ${JSON.stringify(d)} colours=${screenColours()}`);
  console.log(`DIAG screen ${screenState()}`);
  if (!d.vh) mainThreadStack();
  await page.eval(`document.querySelector('.prose-lh').scrollIntoView();await sleep(400)`);
  const r = await page.eval(`return {h1:text('h1'),len:text('.prose-lh').length}`);
  const colours = screenColours();
  console.log(`DIAG lesson after scroll inner=${r.len} colours=${colours}`);
  assert(r.len > 100, `lesson body has ${r.len} chars`);
  assert(colours > 20, `screen looks blank: ${colours} colours`);
  return r.h1;
});

await check("Python cell runs (CDN)", async () => {
  const cell = await page.eval(`const b=[...document.querySelectorAll('.cell button')].find((x)=>x.textContent.includes('Run'));const r=b?.getBoundingClientRect();return {inner:b?.innerText,content:b?.textContent,top:r&&Math.round(r.top),vh:innerHeight}`);
  console.log(`DIAG Run button after reading the top of the page ${JSON.stringify(cell)}`);
  await page.eval(`scrollTo(0,0);await sleep(300)`);
  const off = await page.eval(`const b=[...document.querySelectorAll('.cell button')].find((x)=>x.textContent.includes('Run'));const r=b.getBoundingClientRect();return {inner:b.innerText,content:b.textContent,top:Math.round(r.top),vh:innerHeight}`);
  console.log(`DIAG Run button off screen ${JSON.stringify(off)}`);
  const ok = await page.until(
    "Run button",
    `const open=document.querySelector('.cell-open');if(open){open.click();await sleep(300)}const b=[...document.querySelectorAll('.cell button')].find((x)=>x.textContent.includes('Run'));if(!b)return false;b.scrollIntoView({block:'center'});await sleep(300);b.click();return true`,
  );
  assert(ok, "no Run button");
  const out = await page.until(
    "Python output",
    `const o=document.querySelector('.cell-output');return o&&!o.classList.contains('cell-output-muted')?o.innerText:''`,
    150_000,
  );
  assert(!out.startsWith("Runtime error"), out.slice(0, 200));
  return out.replace(/\s+/g, " ").slice(0, 80);
});

await check("search", async () => {
  await page.go("/");
  await page.eval(`document.querySelector('.search-btn').click()`);
  await page.until("search box", `return document.activeElement?.type==='search'`);
  await page.send("Input.insertText", { text: "closure" });
  const n = await page.until("search hits", `return document.querySelectorAll('.search-hit').length`);
  const href = await page.eval(`const a=document.querySelector('.search-hit');a.click();return a.getAttribute('href')`);
  await page.until("result opened", `return location.pathname===${JSON.stringify("")}+${JSON.stringify(href)}&&!document.querySelector('.search-overlay')&&!!document.querySelector('.prose-lh')`);
  return `${n} hits`;
});

await check("review grading and persistence", async () => {
  await page.go("/review/", "document.querySelector('.toggle')");
  await page.eval(`[...document.querySelectorAll('.toggle')].find((b)=>/^JavaScript/.test(b.innerText)).click();await sleep(200);btn('Start review').click()`);
  await page.until("first card", `return !!btn('Show answer')`);
  await page.eval(`for(const g of ['Again','Hard','Good','Easy']){btn('Show answer').click();await sleep(200);btn(g).click();await sleep(200)}`);
  const cards = await page.eval(`return Object.values(JSON.parse(localStorage['learnhub.srs.v1']))`);
  assert(cards.length === 4, `${cards.length} cards stored`);
  const mins = cards.map((c) => Math.round((c.due - Date.now()) / 60_000));
  assert(mins[0] <= 10 && mins[1] > 1400 && mins[3] > 5700, `due offsets ${mins}`);
  await page.eval(`const k='learnhub.srs.v1';const s=JSON.parse(localStorage[k]);s[Object.keys(s)[1]].due=Date.now()-1000;localStorage[k]=JSON.stringify(s)`);
  await page.reload();
  const note = await page.until("due note", `return /due/.test(text('.panel-note'))&&text('.panel-note')`);
  // The Again card is due in 10 minutes, so only the card moved into the past counts.
  assert(note.startsWith("1 due"), note);
  return note;
});

await check("mock round", async () => {
  await page.go("/mock/", "document.querySelector('.toggle')");
  await page.eval(`btn('5').click();await sleep(200);btn('Start round').click()`);
  await page.until("question", `return !!btn('Reveal model answer')`);
  await page.eval(`for(const m of ['Got it','Partly','Missed','Got it','Partly']){btn('Reveal model answer').click();await sleep(200);btn(m).click();await sleep(200)}`);
  const title = await page.until("result", `return text('.panel-title').startsWith('Score')&&text('.panel-title')`);
  assert(title === "Score: 60%", title);
  await page.reload();
  const hist = await page.until("history", `return text('.plain-list')`);
  assert(/60% on 5 questions/.test(hist), hist);
  return title;
});

await check("progress", async () => {
  await page.go("/progress/", "document.querySelector('.stat')");
  await wait(600);
  const stats = await page.eval(`return [...document.querySelectorAll('.stat')].map((e)=>e.innerText.replace(/\\s+/g,' '))`);
  const has = (s) => stats.includes(s);
  assert(has("1 day streak") && has("60% last mock") && has("1 cards due"), stats.join(", "));
  return stats.join(", ");
});

await check("/research returns real items through native interception", async () => {
  await page.go("/research/", "document.querySelector('.research-status')");
  await page.until("feed", `return !text('.research-status').includes('Updating')`, 60_000);
  await wait(300);
  const r = await page.eval(`const res=await fetch('/api/research');const j=await res.json();return {type:res.headers.get('content-type'),alert:text('[role=alert]'),warn:text('.state-warn'),n:document.querySelectorAll('.feed-item').length,sources:j.sources.map((s)=>s.id+'='+(s.body?'ok':s.error))}`);
  assert(!r.alert, r.alert);
  assert(r.n > 0, "no items");
  assert(r.type?.includes("application/json"), `content type ${r.type}`);
  return `${r.n} items; ${r.sources.join(" ")}${r.warn ? `; warning: ${r.warn}` : ""}`;
});

await check("notes save", async () => {
  await page.go(LESSON);
  await page.until("notes button", `const f=document.querySelector('.notes-fab');if(!f)return false;f.click();return true`);
  await page.until("add note", `const b=btn('+ Lesson note');if(!b)return false;b.click();return true`);
  await page.until("editor", `return document.activeElement?.tagName==='TEXTAREA'`);
  await page.send("Input.insertText", { text: noteText });
  await page.until("save", `const b=btn('Save');if(!b)return false;b.click();return true`);
  await page.until("note listed", `return text('.np-text')===${JSON.stringify(noteText)}`);
});

await check("notes and data persist after app restart", async () => {
  // Leave the app the way a person does, then give Chromium time to commit localStorage to disk: its commit is
  // deferred by seconds, so a process killed right after a save loses that save.
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  await wait(8000);
  page.close();
  adb("shell", "am", "force-stop", PKG);
  await wait(1000);
  adb("forward", "--remove", `tcp:${PORT}`);
  launch();
  await wait(8000); // let the fresh process finish its first page load before attaching
  page = await Page.connect();
  await page.until("restarted app ready", `return document.readyState==='complete'`);
  await page.go("/notes/");
  await page.until("note on Notes page", `return document.body.innerText.includes(${JSON.stringify(noteText)})`);
  await page.go("/mock/", "document.querySelector('.toggle')");
  await page.until("mock history", `return /60% on 5 questions/.test(text('.plain-list'))`);
});

const where = () => page.eval(`return location.pathname+' len='+history.length`);
const focus = () => adb("shell", "dumpsys", "window").split("\n").filter((l) => /mCurrentFocus|mFocusedApp/.test(l)).join(" ").replace(/\s+/g, " ");
await check("Android back button", async () => {
  await page.go("/");
  const nav = await page.eval(`const n=document.querySelector('.tabbar-wrap button').parentElement;const r=n.getBoundingClientRect();return {pos:getComputedStyle(n).position,bottom:Math.round(r.bottom),h:Math.round(r.height),vh:innerHeight,cls:n.className,tag:n.tagName}`);
  console.log(`DIAG tab bar ${JSON.stringify(nav)}`);
  await page.tap(`[...document.querySelectorAll('.tabbar-wrap button')].find((b)=>b.innerText.trim()==='Practice')`);
  await page.until("practice", `return location.pathname==='/practice/'&&!!document.querySelector('a[href="/review/"]')`);
  await page.tap(`document.querySelector('a[href="/review/"]')`);
  await page.until("review", `return location.pathname==='/review/'`);
  console.log(`DIAG taps: ${await where()} ${focus()}`);
  adb("shell", "input", "keyevent", "KEYCODE_BACK");
  await page.until("back to practice", `return location.pathname==='/practice/'`);
  adb("shell", "input", "keyevent", "KEYCODE_BACK");
  await page.until("back to home", `return location.pathname==='/'`);
  assert(focus().includes(PKG), "app left the foreground early");
});

if (page.errors.length) console.log(`Page exceptions: ${page.errors.length}\n${[...new Set(page.errors)].slice(0, 5).join("\n").slice(0, 1500)}`);
deviceLog("end of run");
const failed = results.filter((r) => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);

