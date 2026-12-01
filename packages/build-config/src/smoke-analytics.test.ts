import { describe, expect, it } from "vitest";
import { isCancelledAnalyticsSend, uniquePageViews } from "./smoke-analytics.ts";

const analytics = new Set(["https://eu.i.posthog.com"]);

describe("isCancelledAnalyticsSend", () => {
  it.each(["Load request cancelled", "net::ERR_ABORTED", "NS_BINDING_ABORTED"])(
    "accepts %s on an analytics origin",
    (errorText) => {
      expect(isCancelledAnalyticsSend("https://eu.i.posthog.com/e/", errorText, analytics)).toBe(
        true,
      );
    },
  );

  it("refuses a cancellation anywhere but the analytics origins", () => {
    expect(
      isCancelledAnalyticsSend(
        "https://pdf.example/pdf-sdk/0.8.2/worker.js",
        "net::ERR_ABORTED",
        analytics,
      ),
    ).toBe(false);
  });

  it("refuses any other failure on an analytics origin", () => {
    for (const errorText of [
      "net::ERR_CONNECTION_RESET",
      "net::ERR_BLOCKED_BY_CLIENT",
      undefined,
    ]) {
      expect(isCancelledAnalyticsSend("https://eu.i.posthog.com/e/", errorText, analytics)).toBe(
        false,
      );
    }
  });

  it("refuses everything when the test has no analytics origin", () => {
    expect(
      isCancelledAnalyticsSend("https://eu.i.posthog.com/e/", "net::ERR_ABORTED", new Set()),
    ).toBe(false);
  });

  it("refuses a URL it can't read", () => {
    expect(isCancelledAnalyticsSend("not a url", "net::ERR_ABORTED", analytics)).toBe(false);
  });
});

describe("uniquePageViews", () => {
  it("counts a page view sent twice by a retry once", () => {
    const view = { event: "$pageview", uuid: "01a21cfb-d0e1-7000-8000-000000000001" };
    expect(uniquePageViews([view, { ...view }])).toHaveLength(1);
  });

  it("counts two page views with different uuids twice", () => {
    expect(
      uniquePageViews([
        { event: "$pageview", uuid: "a" },
        { event: "$pageview", uuid: "b" },
      ]),
    ).toHaveLength(2);
  });

  it("counts each page view without a uuid on its own, and ignores other events", () => {
    expect(
      uniquePageViews([
        { event: "$pageview" },
        { event: "$pageview" },
        { event: "document_opened", uuid: "c" },
      ]),
    ).toHaveLength(2);
  });
});
