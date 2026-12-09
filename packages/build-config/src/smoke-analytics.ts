/**
 * Pure helpers for the smoke tests' analytics checks, kept apart from the
 * Playwright fixture so unit tests can run them without a browser.
 */

/**
 * How each engine reports a request it cancelled, such as when the page
 * unloads: WebKit's text, Chromium's error and Firefox's status.
 */
const CANCELLED = /^(Load request cancelled|net::ERR_ABORTED|NS_BINDING_ABORTED)$/;

/**
 * Whether a failed request is an analytics send the browser cancelled, which
 * happens when a test reloads or leaves the page while PostHog is sending.
 * Only a cancellation, and only to one of the analytics origins: any other
 * failure, or a cancelled request anywhere else, still counts.
 *
 * @param url - The failed request's URL.
 * @param errorText - Playwright's `request.failure().errorText`.
 * @param analyticsOrigins - The origins the test answers as analytics.
 */
export function isCancelledAnalyticsSend(
  url: string,
  errorText: string | undefined,
  analyticsOrigins: ReadonlySet<string>,
): boolean {
  if (!errorText || !CANCELLED.test(errorText)) return false;
  try {
    return analyticsOrigins.has(new URL(url).origin);
  } catch {
    return false;
  }
}

/** One event as PostHog's client sends it: `uuid` identifies it across retries. */
export interface SentEvent {
  readonly event: string;
  readonly uuid?: string;
  readonly properties?: Record<string, unknown>;
}

/**
 * The page views among the events, each counted once: PostHog's client may
 * send an event again when a request fails or times out, with the same
 * `uuid`, and PostHog keeps only one. An event without a `uuid` counts on
 * its own.
 */
export function uniquePageViews(events: readonly SentEvent[]): SentEvent[] {
  const seen = new Set<string>();
  return events.filter(({ event, uuid }) => {
    if (event !== "$pageview") return false;
    if (uuid === undefined) return true;
    if (seen.has(uuid)) return false;
    seen.add(uuid);
    return true;
  });
}
