import { Button, Field, NumberField, SegmentedControl } from "@hussmartinez/ui/react";
import { useState } from "react";
import { sizeText } from "../image/files.ts";
import {
  ChosenImage,
  EditorLink,
  ImageDropZone,
  useChosenImage,
  useImageWork,
  WorkStatus,
} from "../image/ui.tsx";
import { type ResizeBy, resizeCommands, resizedName, resizeOutput } from "./logic.ts";

const BY = [
  { value: "width", label: "Width" },
  { value: "height", label: "Height" },
  { value: "box", label: "Fit inside" },
  { value: "percent", label: "Percentage" },
] as const;

/** What a person typed, kept per image, so a new image starts from its own size. */
interface Typed {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly percent: number;
}

export default function ImageResizer() {
  const work = useImageWork();
  const [image, choose] = useChosenImage(work);
  const [by, setBy] = useState<ResizeBy>("width");
  const [stored, setStored] = useState<Typed>();
  const typed: Typed | undefined =
    image &&
    (stored?.id === image.id
      ? stored
      : { id: image.id, width: image.width, height: image.height, percent: 50 });
  const resize = image && typed && resizeOutput({ by, ...typed }, image);
  const busy = work.busy !== undefined;

  function type(change: Partial<Omit<Typed, "id">>) {
    if (!typed) return;
    setStored({ ...typed, ...change });
    work.clear();
  }

  function save() {
    if (!image || !resize) return;
    if (!resize.ok) return work.fail(resize.error);
    const { output, size } = resize;
    void work
      .run("building", (engine, signal, onProgress) =>
        engine.exportInKeptFormat(image, resizeCommands(output), onProgress, signal),
      )
      .then((made) => {
        if (!made) return;
        work.finish({
          blob: made.blob,
          name: resizedName(image.file.name, size, made.type),
          type: made.type,
          width: size.width,
          height: size.height,
          ...(made.fellBack ? { note: "as a PNG, since this browser can't write WebP" } : {}),
        });
      });
  }

  return (
    <div className="app-tool-form">
      <ImageDropZone work={work} onFiles={choose} />
      {image && typed && resize && (
        <>
          <ChosenImage image={image} />
          <SegmentedControl
            label="Resize by"
            value={by}
            onValueChange={(value) => {
              setBy(value);
              work.clear();
            }}
            options={BY.map((option) => ({ ...option, disabled: busy }))}
          />
          <div className="app-size-fields">
            {(by === "width" || by === "box") && (
              <Field label="Width, in pixels">
                <NumberField
                  value={typed.width}
                  min={1}
                  max={image.width}
                  disabled={busy}
                  onValueChange={(width) => type({ width })}
                />
              </Field>
            )}
            {(by === "height" || by === "box") && (
              <Field label="Height, in pixels">
                <NumberField
                  value={typed.height}
                  min={1}
                  max={image.height}
                  disabled={busy}
                  onValueChange={(height) => type({ height })}
                />
              </Field>
            )}
            {by === "percent" && (
              <Field label="Percentage of the original size">
                <NumberField
                  value={typed.percent}
                  min={1}
                  max={100}
                  disabled={busy}
                  onValueChange={(percent) => type({ percent })}
                />
              </Field>
            )}
          </div>
          <p className="app-tool-hint" aria-live="polite">
            {resize.ok
              ? `New size: ${sizeText(resize.size.width, resize.size.height)}. The image keeps its proportions, and is never made larger.`
              : resize.error}
          </p>
          <div className="app-tool-actions">
            <Button variant="primary" onClick={save} disabled={busy}>
              Resize image
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
