# Lighthouse, 2026-12-22 (2026-12-22, http://localhost:4173, mobile: simulated mid range phone on slow 4G)

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | Transfer |
|---|---|---|---|---|---|---|---|
| / | 93 | 100 | 100 | 100 | 2.0 s | 0 | 498 KB |
| /brief/ | 98 | 100 | 100 | 100 | 2.4 s | 0 | 474 KB |
| /record/ | 100 | 100 | 100 | 100 | 0.9 s | 0 | 231 KB |
| /ar/ | 100 | 100 | 100 | 100 | 0.9 s | 0.002 | 399 KB |
| /ar/brief/ | 97 | 100 | 100 | 100 | 2.6 s | 0 | 398 KB |
| /ar/record/ | 100 | 100 | 100 | 100 | 0.9 s | 0 | 302 KB |

## Audits under 90

- /: first-contentful-paint, total-blocking-time, max-potential-fid, forced-reflow-insight, network-dependency-tree-insight, render-blocking-insight
- /brief/: unused-css-rules, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /record/: unused-css-rules, network-dependency-tree-insight, render-blocking-insight
- /ar/: forced-reflow-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/brief/: largest-contentful-paint, unused-css-rules, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/record/: unused-css-rules, network-dependency-tree-insight, render-blocking-insight
