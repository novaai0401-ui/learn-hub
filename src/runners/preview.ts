import { buildResult } from "@/lib/normalize";
import type { Runner } from "@/lib/types";

/**
 * Live preview for TSX/JSX, HTML and CSS.
 *
 * The runner only builds an HTML document; CodeCell shows it in an iframe with sandbox="allow-scripts"
 * (no same-origin), so preview code cannot touch LearnHub, its storage or its cookies.
 * React and Babel load from public CDNs at pinned versions, so TSX previews need an internet connection.
 */

const REACT = "19.2.0";
const BABEL = "7.26.10";

const IMPORT_MAP = {
  imports: {
    react: `https://esm.sh/react@${REACT}`,
    "react/jsx-runtime": `https://esm.sh/react@${REACT}/jsx-runtime`,
    "react-dom": `https://esm.sh/react-dom@${REACT}?deps=react@${REACT}`,
    "react-dom/client": `https://esm.sh/react-dom@${REACT}/client?deps=react@${REACT}`,
    // Small stand-ins so Next.js snippets render outside Next.
    "next/link": "data:text/javascript,import{createElement as h}from'react';export default function Link({href,children,...p}){return h('a',{href:String(href),...p},children)}",
    "next/image": "data:text/javascript,import{createElement as h}from'react';export default function Image({src,alt,width,height,...p}){return h('img',{src:String(src),alt,width,height,...p})}",
  },
};

const BASE_CSS = `body{font:15px/1.5 system-ui,sans-serif;margin:16px;color:#1f2328;background:#fff}#log{margin-top:16px;font:12px/1.4 ui-monospace,monospace;white-space:pre-wrap;border-top:1px solid #ddd;padding-top:8px;color:#444}#log:empty{display:none}.err{color:#b42318}`;

// Reports logs, errors and the document height to the parent page.
const BRIDGE = `<script>
(function(){
  var log=function(){return document.getElementById('log')};
  function line(kind,args){var el=log();if(!el)return;var d=document.createElement('div');if(kind==='error')d.className='err';
    d.textContent=Array.prototype.map.call(args,function(a){try{return typeof a==='string'?a:JSON.stringify(a)}catch(e){return String(a)}}).join(' ');el.appendChild(d)}
  ['log','info','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){line(k,arguments);o.apply(console,arguments)}});
  window.addEventListener('error',function(e){line('error',[e.message])});
  window.addEventListener('unhandledrejection',function(e){line('error',[String(e.reason&&e.reason.message||e.reason)])});
  function size(){parent.postMessage({lhPreviewHeight:document.documentElement.scrollHeight},'*')}
  new ResizeObserver(size).observe(document.documentElement);setTimeout(size,50);
})();
</script>`;

function escapeScript(s: string): string {
  return s.replace(/<\/script/gi, "<\\/script");
}

function htmlDoc(code: string): string {
  if (/<html[\s>]/i.test(code)) return code.replace(/<head[^>]*>/i, (m) => `${m}${BRIDGE}`);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style>${BRIDGE}</head><body>${code}<div id="log"></div></body></html>`;
}

function cssDoc(code: string): string {
  const sample = `<header class="site-header"><h1>Heading</h1><nav><a href="#">Home</a> <a href="#">About</a></nav></header>
<main class="container"><p>A paragraph with <a href="#">a link</a>, <strong>bold</strong> and <code>code</code>.</p>
<div class="card"><h2>Card title</h2><p>Card body text.</p><button class="btn">Button</button></div>
<ul class="list"><li>One</li><li>Two</li><li>Three</li></ul>
<form><label>Email <input type="email" placeholder="you@example.com"></label> <button type="submit">Send</button></form></main>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style><style>${code}</style>${BRIDGE}</head><body>${sample}<p style="font-size:12px;color:#666">Sample markup styled by your CSS. Use an <code>html</code> block to preview your own markup.</p><div id="log"></div></body></html>`;
}

function reactDoc(code: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style>
<script type="importmap">${JSON.stringify(IMPORT_MAP)}</script>${BRIDGE}
<script src="https://unpkg.com/@babel/standalone@${BABEL}/babel.min.js"></script></head>
<body><div id="root"></div><div id="log"></div>
<script id="src" type="text/plain">${escapeScript(code)}</script>
<script type="module">
const fail = (m) => console.error(m);
try {
  let src = document.getElementById('src').textContent;
  // Export the components a snippet defines, so one can be rendered even without "export default".
  if (!/\\bexport\\s+default\\b/.test(src)) {
    const names = [...src.matchAll(/^(?:export\\s+)?(?:function|const|let|class)\\s+([A-Z][A-Za-z0-9_]*)/gm)].map((m) => m[1]);
    const unique = [...new Set(names)].filter((n) => !new RegExp('export\\\\s+(?:function|const|let|class)\\\\s+' + n + '\\\\b').test(src));
    if (unique.length) src += '\\nexport { ' + unique.join(', ') + ' };';
  }
  const out = Babel.transform(src, {
    filename: 'snippet.tsx',
    presets: [['typescript', { isTSX: true, allExtensions: true }], ['react', { runtime: 'automatic' }]],
  }).code;
  const url = URL.createObjectURL(new Blob([out], { type: 'text/javascript' }));
  const mod = await import(url);
  const React = await import('react');
  const { createRoot } = await import('react-dom/client');
  const exported = Object.entries(mod).filter(([, v]) => typeof v === 'function');
  const pick = mod.default || mod.App || (exported.find(([k]) => /^[A-Z]/.test(k)) || [])[1];
  if (!pick) console.log('Ran the snippet. Define or export a component (e.g. function App() { … }) to render it.');
  else {
    class Boundary extends React.Component {
      constructor(p) { super(p); this.state = { error: null }; }
      static getDerivedStateFromError(error) { return { error }; }
      render() { return this.state.error ? React.createElement('pre', { className: 'err' }, String(this.state.error && this.state.error.message || this.state.error)) : this.props.children; }
    }
    createRoot(document.getElementById('root')).render(React.createElement(Boundary, null, React.createElement(pick)));
  }
} catch (e) {
  fail(String(e && e.message || e));
  if (/server|async/i.test(String(e)) || /^\\s*['"]use server['"]/m.test(document.getElementById('src').textContent)) fail('Server Components and Next.js server APIs cannot run in a browser preview.');
}
</script></body></html>`;
}

export const previewRunner: Runner = {
  id: "preview",
  label: "Live preview",
  note: "TSX/JSX renders with real React 19 in a sandboxed frame; HTML and CSS render as a page. React and Babel load from a CDN, so previews need an internet connection.",
  async init() {},
  async run(code, opts) {
    const lang = (opts?.lang ?? "tsx").toLowerCase();
    const html = lang === "html" ? htmlDoc(code) : lang === "css" ? cssDoc(code) : reactDoc(code);
    return { ...buildResult({ stdout: "", stderr: "", tables: [], durationMs: 0 }), previewHtml: html };
  },
  async reset() {},
};
