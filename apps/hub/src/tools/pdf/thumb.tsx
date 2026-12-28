import { useEffect, useRef, useState } from "react";
import type { PdfThumbs } from "./sdk.ts";

/**
 * A page's picture, drawn on a canvas by the SDK's own engine, so the
 * site's policy needs no `blob:` or `data:` image (docs/adr/0013). It's
 * drawn small, and only once it nears the screen: a long PDF's grid holds
 * canvases for the pages shown, not for every page at once. A page that
 * leaves the screen again keeps its picture, which is small.
 *
 * Nothing here touches the browser while rendering, so the build renders
 * the empty frame. Turning or removing the page, or leaving the tool,
 * stops a drawing still in progress.
 */

/** How far, in CSS pixels, beyond the window a page is drawn before it scrolls in. */
const NEAR = "300px";

interface PdfThumbProps {
  /** The file's thumbnails, or none yet: the frame stays empty. */
  readonly thumbs: PdfThumbs | undefined;
  /** The page, counted from 0. */
  readonly pageIndex: number;
  /** Degrees clockwise the page is turned more than its own rotation. */
  readonly rotation?: 0 | 90 | 180 | 270;
}

export function PdfThumb({ thumbs, pageIndex, rotation = 0 }: PdfThumbProps) {
  const frame = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Without the observer, such as in a test, the page counts as near.
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: NEAR },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!near || !thumbs || !element) return;
    const drawing = new AbortController();
    thumbs.render(pageIndex, element, { rotation, signal: drawing.signal }).then(
      () => setDrawn(true),
      // A page that can't be drawn keeps its empty frame: the page's number
      // is still shown, and the tool still works.
      () => undefined,
    );
    return () => drawing.abort();
  }, [near, thumbs, pageIndex, rotation]);

  return (
    <span ref={frame} className="app-pdf-thumb" aria-hidden="true">
      <canvas ref={canvas} className="app-pdf-thumb-canvas" hidden={!drawn} />
    </span>
  );
}
