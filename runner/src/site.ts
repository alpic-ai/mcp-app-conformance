const PAGES = {
  results: { label: "Results", href: "./" },
  method: { label: "How it works", href: "how-it-works.html" },
  architecture: { label: "Architecture", href: "architecture.html" },
} as const;

export function siteStart(page: keyof typeof PAGES, title: string, heading: string, lede: string) {
  const navigation = Object.entries(PAGES).map(([id, { label, href }]) =>
    `<a href="${href}"${id === page ? ' aria-current="page"' : ""}>${label}</a>`,
  ).join("\n      ");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | MCP Apps Conformance</title>
<link rel="icon" href="assets/alpic-favicon-pink.png">
<link rel="stylesheet" href="assets/site.css">
</head><body class="page-${page}">
<a class="skip-link" href="#content">Skip to content</a>
<header class="site-header">
  <div class="wrap header-inner">
    <div class="site-identity"><a href="https://alpic.ai/"><img src="assets/alpic-logo-dark.svg" width="82" height="16" alt="Alpic"></a><span>Labs</span></div>
    <nav aria-label="Conformance pages">
      ${navigation}
    </nav>
    <a class="repo-link" href="https://github.com/alpic-ai/mcp-app-conformance">GitHub <span aria-hidden="true">↗</span></a>
  </div>
</header>
<section class="hero" aria-labelledby="page-title">
  <div class="wrap hero-inner">
    <p class="eyebrow">[ ALPIC LABS / ${PAGES[page].label} ]</p>
    <h1 id="page-title">${heading}</h1>
    <p class="hero-lede">${lede}</p>
  </div>
</section>
<main id="content" class="wrap" tabindex="-1">`;
}

export const siteEnd = `</main>
<footer class="site-footer">
  <div class="wrap footer-inner"><span>MCP Apps Conformance</span><a href="https://alpic.ai/">Built by Alpic <span aria-hidden="true">↗</span></a></div>
</footer>
</body></html>`;

export function tableFrame(label: string, table: string, matrix = false) {
  return `<div class="table-frame${matrix ? " matrix-frame" : ""}" role="region" aria-label="${label}" tabindex="0">${table}</div>`;
}
