#!/usr/bin/env tsx
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { siteEnd, siteStart, tableFrame } from "./site.js";
import type { Clause, Status } from "../../shared/protocol.js";
import type { ManualResultsFile, ResultsFile } from "./results.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const OUT = join(ROOT, "runner", "out");
const CATALOGUE = join(ROOT, "catalogue.json");
const PLATFORMS = join(ROOT, "runner", "platforms.json");

const SPEC_URL: Record<string, string> = {
  "2026-01-26":
    "https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx?plain=1",
  draft:
    "https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/draft/apps.mdx?plain=1",
};
const CLAUSE_ORDER: Clause[] = ["MUST", "MUST NOT", "REQUIRED", "SHOULD", "SHOULD NOT", "MAY"];
const STATUS_CLASS: Record<string, string> = {
  PASS: "pass",
  FAIL: "fail",
  TIMEOUT: "fail",
  SKIP: "skip",
  NOTRUN: "notrun",
  "": "notrun",
};

interface CatalogueEntry {
  id: string;
  clause: Clause;
  vantage?: string;
  spec: string;
  line: number;
  implemented?: boolean;
  bucket?: string;
  askAgent?: boolean;
}

type ReportResultsFile = ResultsFile | ManualResultsFile;
type LoadedResults = ReportResultsFile & { _file: string };

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function latestResult(hostDir: string): LoadedResults | null {
  const files = readdirSync(hostDir)
    .filter((f) => f.startsWith("results-") && f.endsWith(".json"))
    .sort();
  if (files.length === 0) return null;
  const file = files[files.length - 1];
  // Tolerate the legacy Python driver's `rows` key (pre-TS-migration artifacts)
  // alongside the new `results` key so the matrix stays populated until a re-run.
  const d = JSON.parse(readFileSync(join(hostDir, file), "utf8")) as ReportResultsFile & {
    rows?: ResultsFile["results"];
  };
  if ("captureMethod" in d) return { ...d, _file: file };
  return { ...d, results: d.results ?? d.rows ?? [], _file: file };
}

function fmtTime(iso?: string): string {
  if (!iso) return "";
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `${m[1]} ${m[2]} UTC` : iso;
}

function localStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function specLink(e: CatalogueEntry): string {
  const base = SPEC_URL[e.spec];
  const label = `${e.spec} · L${e.line}`;
  if (!base) return esc(label);
  return `<a href="${base}#L${e.line}" target="_blank" rel="noopener">${esc(label)}</a>`;
}

function main(): number {
  const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8")) as CatalogueEntry[];
  const platforms = new Map<string, { name: string; logo: string }>(
    Object.entries(JSON.parse(readFileSync(PLATFORMS, "utf8"))),
  );
  const results: Record<string, LoadedResults> = {};
  if (existsSync(OUT)) {
    for (const name of readdirSync(OUT).sort()) {
      const hd = join(OUT, name);
      const r = latestResult(hd);
      if (r) results[name] = r;
    }
  }
  const hosts = Object.keys(results);
  const byHostRow: Record<string, Record<string, ReportResultsFile["results"][number]>> = {};
  for (const h of hosts) {
    byHostRow[h] = {};
    for (const row of results[h].results ?? []) byHostRow[h][row.id] = row;
  }
  const values: Record<string, string> = {};

  const cell = (host: string, rid: string): string => {
    const row = byHostRow[host][rid];
    if (!row) return '<td class="st notrun"><span class="status-pill" aria-label="Not run">·</span></td>';
    const status = (row.status ?? "").toString().trim();
    const cls = STATUS_CLASS[status] ?? "skip";
    const parts = [row.message, row.caveat].filter((p): p is string => Boolean(p));
    let has = "";
    let tip = "";
    if (parts.length) {
      has = " has-tip";
      tip = `<span class="tip">${parts.map(esc).join("<br>")}</span>`;
    }
    let val = "";
    if (row.value !== undefined && row.value !== null) {
      const key = `${rid}::${host}`;
      values[key] = JSON.stringify(row.value, null, 2);
      val = `<button type="button" class="val-link" onclick="openVal('${key}')" title="Show the value the host provided">ⓥ</button>`;
    }
    return `<td class="st ${cls}${has}"><span class="status-pill">${esc(status || "—")}</span>${val}${tip}</td>`;
  };

  const impl = catalogue.filter((e) => e.implemented);
  const pending = catalogue.filter((e) => !e.implemented);
  const ncol = 1 + hosts.length;

  const hostHeader = (h: string): string => {
    const platform = platforms.get(h);
    const name = platform?.name ?? h;
    const logo = platform
      ? `<img class="host-logo" src="assets/platforms/${esc(platform.logo)}" width="26" height="26" alt="">`
      : "";
    let rec = "";
    if (existsSync(join(ROOT, "docs", "recordings", `${h}.webm`))) {
      rec = `<div class="host-meta"><button type="button" class="rec-link" onclick="openRec('${h}')" aria-label="Watch ${esc(name)} recording">▶ Recording</button></div>`;
    }
    const run = results[h];
    const capture = "captureMethod" in run
      ? '<div class="host-meta">Manual capture</div>'
      : "";
    const info = run.hostInfo;
    const implLabel = info
      ? [info.title ?? info.name, info.version].filter(Boolean).join(" ")
      : "";
    const impl = implLabel
      ? `<div class="host-meta" title="MCP client implementation reported by the host">${esc(implLabel)}</div>`
      : "";
    const stamp = fmtTime(run.capturedAt);
    const date = run.capturedAt
      ? `<div class="host-meta"><time datetime="${esc(run.capturedAt)}" title="${esc(stamp)}">${esc(/^\d{4}-\d{2}-\d{2}/.exec(stamp)?.[0] ?? stamp)}</time></div>`
      : "";
    return (
      `<th class="host" scope="col"><div class="host-identity">${logo}<span class="host-name">${esc(name)}</span></div>` +
      `${date}${impl}${capture}${rec}</th>`
    );
  };

  const headCells = hosts.map(hostHeader).join("");

  let body = "";
  for (const clause of CLAUSE_ORDER) {
    const rows = impl.filter((e) => e.clause === clause);
    if (!rows.length) continue;
    body += `<tr class="section"><td colspan="${ncol}"><span class="section-label">${esc(clause)}</span></td></tr>`;
    for (const e of rows) {
      body +=
        `<tr><td class="id">${esc(e.id)}` +
        `<div class="sub">${esc(e.vantage ?? "")} · ${specLink(e)}</div></td>` +
        hosts.map((h) => cell(h, e.id)).join("") +
        "</tr>";
    }
  }

  let pend = "";
  if (pending.length) {
    pend =
      '<table class="pending"><thead><tr><th>Test</th><th>Clause</th><th>Vantage</th><th>Spec</th></tr></thead><tbody>';
    for (const clause of CLAUSE_ORDER) {
      for (const e of pending.filter((x) => x.clause === clause)) {
        pend +=
          `<tr><td class="id">${esc(e.id)}</td>` +
          `<td>${esc(e.clause)}</td><td>${esc(e.vantage ?? "")}</td>` +
          `<td>${specLink(e)}</td></tr>`;
      }
    }
    pend += "</tbody></table>";
  }

  const generated = localStamp();
  const valuesJs = JSON.stringify(values);
  const doc = `${siteStart("results", "Results", "MCP Apps <span>Conformance</span>", "Compare how hosts implement the MCP Apps specification, requirement by requirement.")}
<div class="results-head"><h2>Host results</h2><p class="gen">${hosts.length} ${hosts.length === 1 ? "platform" : "platforms"} · ${impl.length} tests · Generated ${generated.slice(0, 10)}</p></div>
<p class="note">One run per platform. A FAIL under SHOULD or MAY means the behavior wasn't observed, not that the host violated the spec.</p>
<div class="legend" aria-label="Result key"><span class="status-pill pass">PASS</span><span class="status-pill fail">FAIL / TIMEOUT</span><span class="status-pill notrun">NOT RUN</span><p>Hover over a result for details.</p></div>
${tableFrame("Host results matrix", `<table class="matrix"><thead><tr><th class="corner" scope="col">Test</th>${headCells}</tr></thead><tbody>${body}</tbody></table>`, true)}
<p class="note">Some verdicts were confirmed manually. Follow a spec link to read the requirement.</p>
${pend ? `<h2>Not yet implemented</h2>\n${tableFrame("Not yet implemented tests", pend)}` : ""}
<dialog id="val-dialog" class="val-dialog" aria-labelledby="val-title">
  <div class="val-head"><h2 id="val-title">value</h2><button type="button" class="val-close" aria-label="Close" onclick="document.getElementById('val-dialog').close()">×</button></div>
  <pre id="val-body"></pre>
</dialog>
<dialog id="rec-dialog" class="rec-dialog" aria-labelledby="rec-title">
  <div class="val-head"><h2 id="rec-title">recording</h2><button type="button" class="val-close" aria-label="Close" onclick="document.getElementById('rec-dialog').close()">×</button></div>
  <video id="rec-video" controls preload="metadata"></video>
</dialog>
<script>
const VALUES = ${valuesJs};
function openVal(k) {
  document.getElementById('val-title').textContent = k;
  document.getElementById('val-body').textContent = VALUES[k] || '(no value)';
  document.getElementById('val-dialog').showModal();
}
function openRec(h) {
  const v = document.getElementById('rec-video');
  document.getElementById('rec-title').textContent = h + ' — session recording';
  v.src = 'recordings/' + h + '.webm';
  document.getElementById('rec-dialog').showModal();
  v.play().catch(() => {});
}
document.getElementById('rec-dialog').addEventListener('close', () => {
  const v = document.getElementById('rec-video');
  v.pause();
  v.removeAttribute('src');
  v.load();
});
</script>
${siteEnd}`;

  const outFile = join(ROOT, "docs", "index.html");
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, doc);
  console.log(`Wrote ${outFile}`);
  console.log(
    `Hosts: ${hosts.map((h) => `${h} (${results[h]._file})`).join(", ") || "none"}`,
  );
  console.log(`Implemented: ${impl.length} · pending: ${pending.length}`);
  return 0;
}

main();
