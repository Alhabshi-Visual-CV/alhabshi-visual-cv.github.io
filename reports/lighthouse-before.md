# Lighthouse, before (2026-12-21, mobile: simulated mid range phone on slow 4G)

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | Transfer |
|---|---|---|---|---|---|---|---|
| / | 66 | 98 | 100 | 91 | 1.9 s | 0 | 446 KB |
| /brief/ | 61 | 100 | 100 | 90 | 4.2 s | 0.932 | 466 KB |
| /record/ | 96 | 100 | 100 | 90 | 2.7 s | 0 | 205 KB |
| /ar/ | 98 | 99 | 100 | 91 | 1.7 s | 0.054 | 1044 KB |
| /ar/brief/ | 73 | 100 | 100 | 90 | 2.4 s | 0.942 | 324 KB |
| /ar/record/ | 92 | 100 | 100 | 90 | 3.3 s | 0.019 | 227 KB |

## Audits under 90

- /: first-contentful-paint, speed-index, total-blocking-time, max-potential-fid, interactive, mainthread-work-breakdown, heading-order, hreflang, network-dependency-tree-insight, render-blocking-insight
- /brief/: largest-contentful-paint, cumulative-layout-shift, interactive, layout-shifts, unused-css-rules, hreflang, cls-culprits-insight, network-dependency-tree-insight, render-blocking-insight
- /record/: largest-contentful-paint, unused-css-rules, hreflang, network-dependency-tree-insight, render-blocking-insight
- /ar/: unsized-images, heading-order, hreflang, forced-reflow-insight, image-delivery-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/brief/: cumulative-layout-shift, layout-shifts, unused-css-rules, hreflang, cls-culprits-insight, network-dependency-tree-insight, render-blocking-insight
- /ar/record/: largest-contentful-paint, unused-css-rules, hreflang, network-dependency-tree-insight, render-blocking-insight
