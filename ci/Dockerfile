# The browser test image: Playwright's, with the browsers and their system
# libraries preinstalled (docs/adr/0003). CI's per-app jobs run in it, and
# hm-in-image runs local browser tests in it. Nothing builds this file: CI
# reads the image from the FROM line, which is its only copy. Its tag must
# equal the Playwright version in the pnpm catalog, which
# hm-check-playwright-image checks.
FROM mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe
