# Lighthouse, after (2026-12-21, mobile: simulated mid range phone on slow 4G)

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | Transfer |
|---|---|---|---|---|---|---|---|
| / | 99 | 100 | 100 | 100 | 1.7 s | 0 | 495 KB |
| /brief/ | 98 | 100 | 100 | 100 | 2.5 s | 0 | 473 KB |
| /record/ | 100 | 100 | 100 | 100 | 0.9 s | 0 | 229 KB |
| /ar/ | 99 | 100 | 100 | 100 | 0.9 s | 0.039 | 395 KB |
| /ar/brief/ | 99 | 100 | 100 | 100 | 2.2 s | 0.004 | 421 KB |
| /ar/record/ | 96 | 100 | 100 | 100 | 2.7 s | 0 | 300 KB |

## Audits under 90

- /: network-dependency-tree-insight, render-blocking-insight
- /brief/: unused-css-rules, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /record/: unused-css-rules, network-dependency-tree-insight, render-blocking-insight
- /ar/: forced-reflow-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/brief/: unused-css-rules, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/record/: largest-contentful-paint, unused-css-rules, network-dependency-tree-insight, render-blocking-insight
