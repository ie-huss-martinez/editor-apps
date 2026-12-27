/**
 * A region of an image, marked by dragging on it or typed in pixels, for
 * the crop and redact tools: a rectangle in whole pixels of the upright
 * image, as image-sdk's crops and redactions are.
 */

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A rectangle in whole pixels, at least 1 × 1, inside the image. */
export interface Region extends Point, Size {}

/** Where the image is shown on screen, as `getBoundingClientRect` gives it. */
export interface Box extends Size {
  readonly left: number;
  readonly top: number;
}

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The whole image, as a region. */
export function wholeImage(image: Size): Region {
  return { x: 0, y: 0, width: image.width, height: image.height };
}

/** A point on screen, such as the pointer, in pixels of the image shown in `box`, kept inside it. */
export function toImagePoint(clientX: number, clientY: number, box: Box, image: Size): Point {
  const scaleX = box.width > 0 ? image.width / box.width : 0;
  const scaleY = box.height > 0 ? image.height / box.height : 0;
  return {
    x: within((clientX - box.left) * scaleX, 0, image.width),
    y: within((clientY - box.top) * scaleY, 0, image.height),
  };
}

/**
 * The region between two points dragged on the image, whichever way the
 * drag went: rounded outward to whole pixels, so it covers everything the
 * drag touched, and kept inside the image. `undefined` if it's empty.
 */
export function regionBetween(from: Point, to: Point, image: Size): Region | undefined {
  const left = within(Math.floor(Math.min(from.x, to.x)), 0, image.width);
  const top = within(Math.floor(Math.min(from.y, to.y)), 0, image.height);
  const right = within(Math.ceil(Math.max(from.x, to.x)), 0, image.width);
  const bottom = within(Math.ceil(Math.max(from.y, to.y)), 0, image.height);
  if (right - left < 1 || bottom - top < 1) return undefined;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * A region a person typed, in whole pixels and inside the image: its corner
 * on the image, and its size at least 1 × 1 and no larger than what's left
 * of the image past the corner. A value that isn't a number counts as 0.
 */
export function fitRegion(region: Region, image: Size): Region {
  const whole = (value: number) => (Number.isFinite(value) ? Math.round(value) : 0);
  const x = within(whole(region.x), 0, image.width - 1);
  const y = within(whole(region.y), 0, image.height - 1);
  return {
    x,
    y,
    width: within(whole(region.width), 1, image.width - x),
    height: within(whole(region.height), 1, image.height - y),
  };
}

/** Whether a region is the whole image. */
export function isWholeImage(region: Region, image: Size): boolean {
  return (
    region.x === 0 &&
    region.y === 0 &&
    region.width === image.width &&
    region.height === image.height
  );
}

/** "200 × 100 pixels, 10 from the left and 20 from the top". */
export function regionText(region: Region): string {
  const n = (value: number) => value.toLocaleString("en");
  return `${n(region.width)} × ${n(region.height)} pixels, ${n(region.x)} from the left and ${n(region.y)} from the top`;
}
