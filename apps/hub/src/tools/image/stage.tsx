import { Field, NumberField } from "@hussmartinez/ui/react";
import { type PointerEvent, useEffect, useId, useRef, useState } from "react";
import type { OpenedImage } from "./engine.ts";
import {
  fitRegion,
  isWholeImage,
  type Point,
  type Region,
  regionBetween,
  type Size,
  toImagePoint,
} from "./region.ts";

/**
 * Marking a region of an image, for the crop and redact tools: by dragging
 * on its preview with a pointer, or by typing it in pixels, which is the
 * way by keyboard (WCAG 2.5.7, dragging movements).
 *
 * The preview is a canvas the image's bitmap is drawn on, with the regions
 * drawn over it, so the policy needs no `blob:` image and the page no
 * inline style. It appears only once an image is chosen, so the build never
 * renders it.
 */

/** How far, in CSS pixels, the pointer moves before a press counts as a drag, not a click. */
const DRAG_THRESHOLD = 4;

interface RegionStageProps {
  readonly image: OpenedImage;
  /** The canvas's accessible name, which says what's marked on it. */
  readonly label: string;
  /** How the regions look: the area kept by a crop, or the areas a redaction covers. */
  readonly look: "crop" | "redact";
  readonly regions: readonly Region[];
  /** Called with the region a drag marked, once it's let go. */
  readonly onDraw: (region: Region) => void;
  /** Whether marking is off, such as while the new image is being made. */
  readonly disabled?: boolean;
  readonly "aria-describedby"?: string;
}

interface Drag {
  readonly pointerId: number;
  readonly from: Point;
  readonly start: { readonly x: number; readonly y: number };
}

/** The image's preview, with its regions, on which a drag marks a new one. */
export function RegionStage({
  image,
  label,
  look,
  regions,
  onDraw,
  disabled = false,
  "aria-describedby": describedBy,
}: RegionStageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag>(undefined);
  const [drawing, setDrawing] = useState<Region>();
  const { preview } = image;

  // A drag still in progress when marking turns off isn't shown, and ends
  // with no region.
  const shown = disabled ? undefined : drawing;

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    draw(context, element, image, look, regions, shown);
  }, [image, look, regions, shown]);

  function pointAt(event: PointerEvent<HTMLCanvasElement>): Point {
    return toImagePoint(
      event.clientX,
      event.clientY,
      event.currentTarget.getBoundingClientRect(),
      image,
    );
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled || event.button !== 0 || drag.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      from: pointAt(event),
      start: { x: event.clientX, y: event.clientY },
    };
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    setDrawing(regionBetween(current.from, pointAt(event), image));
  }

  function onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId) return;
    drag.current = undefined;
    setDrawing(undefined);
    const moved = Math.hypot(event.clientX - current.start.x, event.clientY - current.start.y);
    if (disabled || moved < DRAG_THRESHOLD) return;
    const region = regionBetween(current.from, pointAt(event), image);
    if (region) onDraw(region);
  }

  function cancel(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = undefined;
    setDrawing(undefined);
  }

  return (
    <canvas
      ref={canvas}
      className={`app-image-canvas app-image-stage${disabled ? " app-image-stage-disabled" : ""}`}
      width={preview.width}
      height={preview.height}
      role="img"
      aria-label={label}
      aria-describedby={describedBy}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
    />
  );
}

/** Draws the preview, then the regions over it, in canvas pixels. */
function draw(
  context: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  image: OpenedImage,
  look: "crop" | "redact",
  regions: readonly Region[],
  drawing: Region | undefined,
): void {
  const { width, height } = canvas;
  // One scale for each axis, as the pointer is mapped: the preview's size
  // is rounded, so its proportions can differ from the image's slightly.
  const scaleX = width / image.width;
  const scaleY = height / image.height;
  // One CSS pixel, in canvas pixels, so the outlines look the same at any size.
  const shown = canvas.getBoundingClientRect().width;
  const line = shown > 0 ? width / shown : 1;
  const rect = (region: Region) =>
    [region.x * scaleX, region.y * scaleY, region.width * scaleX, region.height * scaleY] as const;
  // A dark line with a light one inside it, which shows on any picture.
  const outline = (region: Region, dashed: boolean) => {
    context.setLineDash(dashed ? [4 * line, 4 * line] : []);
    context.lineWidth = 3 * line;
    context.strokeStyle = "#000000";
    context.strokeRect(...rect(region));
    context.lineWidth = line;
    context.strokeStyle = "#ffffff";
    context.strokeRect(...rect(region));
  };

  context.clearRect(0, 0, width, height);
  context.drawImage(image.preview, 0, 0, width, height);
  if (look === "crop") {
    const crop = drawing ?? regions[0];
    if (!crop || isWholeImage(crop, image)) return;
    // Dims what the crop leaves out.
    context.beginPath();
    context.rect(0, 0, width, height);
    context.rect(...rect(crop));
    context.fillStyle = "rgb(0 0 0 / 60%)";
    context.fill("evenodd");
    outline(crop, drawing !== undefined);
    return;
  }
  for (const region of regions) {
    context.fillStyle = "#000000";
    context.fillRect(...rect(region));
    outline(region, false);
  }
  if (drawing) outline(drawing, true);
}

interface RegionFieldsProps {
  /** The fields' group name, such as "Area to keep". */
  readonly legend: string;
  readonly image: Size;
  readonly region: Region;
  readonly onChange: (region: Region) => void;
  readonly disabled?: boolean;
}

/**
 * A region in pixels: its left and top edges, and its width and height.
 * Each value is kept inside the image as it's committed.
 */
export function RegionFields({
  legend,
  image,
  region,
  onChange,
  disabled = false,
}: RegionFieldsProps) {
  const hint = useId();
  const set = (key: keyof Region) => (value: number) =>
    onChange(fitRegion({ ...region, [key]: value }, image));
  return (
    <fieldset className="app-region-fields" aria-describedby={hint} disabled={disabled}>
      <legend>{legend}</legend>
      <p id={hint} className="app-tool-hint">
        In pixels, from the image's top left corner. The image is {image.width.toLocaleString("en")}{" "}
        × {image.height.toLocaleString("en")}.
      </p>
      <Field label="Left">
        <NumberField value={region.x} min={0} max={image.width - 1} onValueChange={set("x")} />
      </Field>
      <Field label="Top">
        <NumberField value={region.y} min={0} max={image.height - 1} onValueChange={set("y")} />
      </Field>
      <Field label="Width">
        <NumberField
          value={region.width}
          min={1}
          max={image.width - region.x}
          onValueChange={set("width")}
        />
      </Field>
      <Field label="Height">
        <NumberField
          value={region.height}
          min={1}
          max={image.height - region.y}
          onValueChange={set("height")}
        />
      </Field>
    </fieldset>
  );
}
