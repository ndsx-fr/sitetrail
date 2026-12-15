import type { Finding, PageSummary, Scores, TracedFlow, Trail } from "../core/types";
import { describeStep } from "./describe";
import type { Emitter } from "./emitter";

const esc = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

const grade = (score: number) => (score >= 85 ? "good" : score >= 60 ? "fair" : "poor");

function scoreCard(label: string, value: number, hint: string): string {
  return `<div class="card ${grade(value)}"><div class="label">${esc(label)}</div><div class="value">${value}</div><div class="hint">${esc(hint)}</div></div>`;
}

function shot(finding: Finding, pages: readonly PageSummary[]): string {
  const page = pages.find((p) => p.url === finding.url);
  const s = page?.screenshot;
  if (!s) return "";
  const r = finding.rect;
  const box =
    r && r.y + r.height <= s.height
      ? `<span class="box" style="left:${(r.x / s.width) * 100}%;top:${(r.y / s.height) * 100}%;width:${Math.max(1, (r.width / s.width) * 100)}%;height:${Math.max(0.5, (r.height / s.height) * 100)}%"></span>`
      : "";
  const focus = r ? Math.max(0, Math.min(100, ((r.y + r.height / 2) / s.height) * 100)) : 0;
  return `<a class="shot" href="${esc(s.path)}" target="_blank" style="--focus:${focus}%"><span class="frame"><img loading="lazy" src="${esc(s.path)}" alt="Screenshot of ${esc(page.title || page.url)}">${box}</span></a>`;
}

function findingHtml(f: Finding, pages: readonly PageSummary[]): string {
  const where = f.target ? `<code>${esc(f.target.css)}</code>` : "whole page";
  const more = f.pages.length > 1 ? ` · on ${f.pages.length} pages` : "";
  return `<article class="finding sev-${f.severity}">
  <div class="meta"><span class="sev">${f.severity}</span><span class="lens">${f.lens}</span><code class="rule">${esc(f.rule)}</code></div>
  <h3>${esc(f.title)}</h3>
  <p class="fix"><strong>Fix:</strong> ${esc(f.fix)}</p>
  <p class="where">${where} · <a href="${esc(f.url)}">${esc(f.url)}</a>${more}</p>
  ${shot(f, pages)}
</article>`;
}

function flowHtml(flow: TracedFlow): string {
  const steps = flow.steps
    .map(
      (s) =>
        `<li class="${s.performed ? "done" : "skipped"}">${esc(describeStep(s))}${s.note ? ` <em>${esc(s.note)}</em>` : ""}</li>`,
    )
    .join("");
  return `<details class="flow"><summary><span class="pill ${grade(flow.score.overall)}">${flow.score.overall}</span> ${esc(flow.goal)} <span class="muted">· ${esc(flow.status)} · ${esc(new URL(flow.startUrl).pathname)}</span></summary>
  <ol>${steps}</ol>${flow.error ? `<p class="error">${esc(flow.error)}</p>` : ""}</details>`;
}

function scoreLine(s: Scores) {
  return `${s.overall}/100 (structural ${s.structural}, visual ${s.visual})`;
}

export function renderReport(trail: Trail): string {
  const counts = { critical: 0, major: 0, minor: 0 };
  for (const f of trail.findings) counts[f.severity]++;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sitetrail report · ${esc(trail.site.name)}</title>
<style>
:root{--ink:#14161a;--muted:#626a75;--line:#e4e7ec;--bg:#fafafa;--good:#0f7b4b;--fair:#a35c00;--poor:#c0262d;--accent:#2f4bff}
*{box-sizing:border-box}body{margin:0;font:15px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg)}
main{max-width:980px;margin:0 auto;padding:40px 20px 80px}header p{color:var(--muted);margin:4px 0}
h1{font-size:28px;margin:0 0 4px}h2{font-size:19px;margin:44px 0 14px}h3{font-size:16px;margin:6px 0}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:24px 0}
.card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px}.card .label{color:var(--muted);font-size:13px}
.card .value{font-size:40px;font-weight:700;line-height:1.1}.card .hint{color:var(--muted);font-size:12px}
.good .value,.pill.good{color:var(--good)}.fair .value,.pill.fair{color:var(--fair)}.poor .value,.pill.poor{color:var(--poor)}
.note{background:#fff;border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:8px;padding:12px 16px;color:var(--muted)}
.flow{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 16px;margin:8px 0}.flow summary{cursor:pointer;font-weight:600}
.flow li.skipped{color:var(--muted)}.flow em{color:var(--muted);font-size:13px}.pill{display:inline-block;min-width:34px;font-weight:700}
.muted{color:var(--muted);font-weight:400}.error{color:var(--poor)}
.finding{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px;margin:12px 0}
.meta{display:flex;gap:8px;align-items:center;font-size:12px}.sev{font-weight:700;text-transform:uppercase;letter-spacing:.04em}
.sev-critical .sev{color:var(--poor)}.sev-major .sev{color:var(--fair)}.sev-minor .sev{color:var(--muted)}
.lens{background:#eef0f4;border-radius:99px;padding:1px 8px}.rule{color:var(--muted)}.fix{margin:6px 0}.where{color:var(--muted);font-size:13px;word-break:break-all}
code{font:12px ui-monospace,SFMono-Regular,Menlo,monospace}
.shot{display:block;max-height:260px;overflow:hidden;border:1px solid var(--line);border-radius:8px;margin-top:10px}
.frame{position:relative;display:block;transform:translateY(calc(-1 * max(0%, var(--focus) - 12%)))}.frame img{display:block;width:100%}
.box{position:absolute;outline:3px solid var(--poor);outline-offset:2px;border-radius:3px;background:rgba(192,38,45,.08)}
footer{margin-top:60px;color:var(--muted);font-size:13px}a{color:var(--accent)}
@media (max-width:640px){.cards{grid-template-columns:1fr}}
</style>
</head>
<body><main>
<header>
<h1>${esc(trail.site.name)}</h1>
<p>Agent-readiness report for <a href="${esc(trail.site.origin)}">${esc(trail.site.origin)}</a> · ${trail.stats.pages} pages · ${new Date(trail.generatedAt).toUTCString()}</p>
</header>
<section class="cards">
${scoreCard("Overall", trail.score.overall, "How easily AI agents can use this site")}
${scoreCard("Structural", trail.score.structural, "Agents that read the page (DOM, accessibility tree)")}
${scoreCard("Visual", trail.score.visual, "Agents that look at the screen, like Skydive")}
</section>
<p class="note">${counts.critical} critical, ${counts.major} major and ${counts.minor} minor issues. Your future customers will increasingly
ask an AI agent to contact you, book or buy for them. Each issue below is a place where that agent can get stuck.</p>

<h2>Key flows (${trail.flows.length})</h2>
${trail.flows.map(flowHtml).join("\n") || '<p class="muted">No key flows found.</p>'}

<h2>Issues (${trail.findings.length})</h2>
${trail.findings.map((f) => findingHtml(f, trail.pages)).join("\n") || '<p class="muted">No issues found.</p>'}

<h2>Generated files</h2>
<p><code>trail.json</code> (source of this report), <code>agents.md</code> (publish on your site for page-reading agents),
<code>skills/</code> (a ChatGPT / Codex skill) and <code>flows/*.spec.ts</code> (Playwright tests). Pixel agents such as Skydive do not
read <code>agents.md</code>: fixing the issues above is what helps them.</p>
<footer>Score ${esc(scoreLine(trail.score))} · Generated by <a href="https://github.com/ndsx-fr/sitetrail">Sitetrail</a> ${esc(trail.tool.version)} · Need help fixing these? <a href="https://ndsx.fr">NDSX</a></footer>
</main></body></html>
`;
}

export const reportEmitter: Emitter = {
  name: "report.html",
  render: (trail) => [{ path: "report.html", content: renderReport(trail) }],
};
