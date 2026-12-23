# The browser test image: Playwright's, with the browsers and their system
# libraries preinstalled (docs/adr/0003). CI's per-app jobs run in it, and
# hm-in-image runs local browser tests in it. Nothing builds this file: CI
# reads the image from the FROM line, which is its only copy. Its tag must
# equal the Playwright version in the pnpm catalog, which
# hm-check-playwright-image checks.
FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199
