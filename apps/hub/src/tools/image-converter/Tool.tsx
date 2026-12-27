import { Button, Field, SegmentedControl, Slider } from "@hussmartinez/ui/react";
import { useState } from "react";
import { changeText, type OutputType } from "../image/files.ts";
import {
  BitmapCanvas,
  ChosenImage,
  EditorLink,
  ImageDropZone,
  ToolError,
  useChosenImage,
  useImageWork,
  WorkStatus,
} from "../image/ui.tsx";
import {
  CONVERT_TYPES,
  convertedName,
  convertFormat,
  DEFAULT_QUALITY,
  hasQuality,
} from "./logic.ts";

export default function ImageConverter() {
  const work = useImageWork();
  const [image, choose] = useChosenImage(work);
  const [type, setType] = useState<OutputType>("jpeg");
  const [quality, setQuality] = useState(DEFAULT_QUALITY);
  const busy = work.busy !== undefined;

  function convert() {
    if (!image) return;
    void work
      .run("building", async (engine, signal, onProgress) => {
        try {
          return await engine.exportImage(
            image,
            [],
            convertFormat(type, quality),
            onProgress,
            signal,
          );
        } catch (error) {
          if (type === "webp" && engine.isUnsupportedOutput(error)) {
            throw new ToolError(
              "This browser can't write WebP. Choose JPEG or PNG, or use another browser.",
            );
          }
          throw error;
        }
      })
      .then((blob) => {
        if (!blob) return;
        work.finish({
          blob,
          name: convertedName(image.file.name, type),
          type,
          width: image.width,
          height: image.height,
          note: changeText(image.file.size, blob.size),
        });
      });
  }

  return (
    <div className="app-tool-form">
      <ImageDropZone work={work} onFiles={choose} />
      {image && (
        <>
          <ChosenImage image={image} />
          <BitmapCanvas bitmap={image.preview} label="The chosen image" />
          <SegmentedControl
            label="Convert to"
            value={type}
            onValueChange={(value) => {
              setType(value);
              work.clear();
            }}
            options={CONVERT_TYPES.map((option) => ({ ...option, disabled: busy }))}
          />
          {hasQuality(type) ? (
            <Field
              label="Quality"
              description="Lower makes a smaller file, with more visible loss."
            >
              <Slider
                min={1}
                max={100}
                value={quality}
                disabled={busy}
                onValueChange={setQuality}
                onValueCommit={() => work.clear()}
                formatValue={(value) => `${value}%`}
              />
            </Field>
          ) : (
            <p className="app-tool-hint">
              PNG keeps every pixel as it is, so it has no quality setting.
            </p>
          )}
          {hasQuality(type) && (
            // The slider says its value to screen readers itself.
            <p className="app-tool-hint" aria-hidden="true">
              Quality {quality}%
            </p>
          )}
          <div className="app-tool-actions">
            <Button variant="primary" onClick={convert} disabled={busy}>
              Convert image
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
