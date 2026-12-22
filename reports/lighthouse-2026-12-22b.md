# Lighthouse, 2026-12-22b (2026-12-22, http://localhost:4173, mobile: simulated mid range phone on slow 4G)

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | Transfer |
|---|---|---|---|---|---|---|---|
| / | 99 | 100 | 100 | 100 | 1.7 s | 0 | 499 KB |
| /brief/ | 98 | 100 | 100 | 100 | 2.3 s | 0 | 475 KB |
| /record/ | 100 | 100 | 100 | 100 | 0.9 s | 0 | 232 KB |
| /ar/ | 100 | 100 | 100 | 100 | 0.9 s | 0.002 | 400 KB |
| /ar/brief/ | 99 | 100 | 100 | 100 | 2.1 s | 0.002 | 399 KB |
| /ar/record/ | 96 | 100 | 100 | 100 | 2.7 s | 0 | 302 KB |

## Audits under 90

- /: forced-reflow-insight, network-dependency-tree-insight, render-blocking-insight
- /brief/: unused-css-rules, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /record/: unused-css-rules, network-dependency-tree-insight, render-blocking-insight
- /ar/: forced-reflow-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/brief/: unused-css-rules, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/record/: largest-contentful-paint, unused-css-rules, network-dependency-tree-insight, render-blocking-insight
