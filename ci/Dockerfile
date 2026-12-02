# The browser test image: Playwright's, with the browsers and their system
# libraries preinstalled (docs/adr/0003). CI's per-app jobs run in it, and
# hm-in-image runs local browser tests in it. Nothing builds this file: CI
# reads the image from the FROM line, which is its only copy. Its tag must
# equal the Playwright version in the pnpm catalog, which
# hm-check-playwright-image checks.
FROM mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5
