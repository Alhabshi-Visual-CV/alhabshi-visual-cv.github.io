# Lighthouse, live (2026-12-21, https://alhabshi-portfolio.github.io/run-of-show, mobile: simulated mid range phone on slow 4G)

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | Transfer |
|---|---|---|---|---|---|---|---|
| / | 100 | 100 | 100 | 100 | 1.2 s | 0 | 494 KB |
| /brief/ | 99 | 100 | 100 | 100 | 2.1 s | 0 | 472 KB |
| /record/ | 99 | 100 | 100 | 100 | 2.1 s | 0 | 229 KB |
| /ar/ | 97 | 100 | 100 | 100 | 1.9 s | 0 | 394 KB |
| /ar/brief/ | 100 | 100 | 100 | 100 | 1.3 s | 0.004 | 420 KB |
| /ar/record/ | 99 | 100 | 100 | 100 | 2.0 s | 0 | 299 KB |

## Audits under 90

- /: cache-insight, network-dependency-tree-insight, render-blocking-insight
- /brief/: unused-css-rules, cache-insight, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /record/: unused-css-rules, cache-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/: first-contentful-paint, cache-insight, forced-reflow-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/brief/: unused-css-rules, cache-insight, lcp-discovery-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/record/: unused-css-rules, cache-insight, network-dependency-tree-insight, render-blocking-insight
