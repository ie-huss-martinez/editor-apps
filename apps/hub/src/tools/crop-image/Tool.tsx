import { Button } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import { type Region, regionText, wholeImage } from "../image/region.ts";
import { RegionFields, RegionStage } from "../image/stage.tsx";
import {
  ChosenImage,
  EditorLink,
  ImageDropZone,
  useChosenImage,
  useImageWork,
  WorkStatus,
} from "../image/ui.tsx";
import { cropCommands, croppedName } from "./logic.ts";

export default function CropImage() {
  const work = useImageWork();
  const [image, choose] = useChosenImage(work);
  // The crop belongs to the image it was marked on: a new image starts whole.
  const [marked, setMarked] = useState<{ readonly id: string; readonly region: Region }>();
  const hint = useId();
  const crop = image && (marked?.id === image.id ? marked.region : wholeImage(image));

  function mark(region: Region) {
    if (!image) return;
    setMarked({ id: image.id, region });
    work.clear();
  }

  function save() {
    if (!image || !crop) return;
    void work
      .run("building", (engine, signal, onProgress) =>
        engine.exportInKeptFormat(image, cropCommands(crop, image), onProgress, signal),
      )
      .then((made) => {
        if (!made) return;
        work.finish({
          blob: made.blob,
          name: croppedName(image.file.name, made.type),
          type: made.type,
          width: crop.width,
          height: crop.height,
          ...(made.fellBack ? { note: "as a PNG, since this browser can't write WebP" } : {}),
        });
      });
  }

  return (
    <div className="app-tool-form">
      <ImageDropZone work={work} onFiles={choose} />
      {image && crop && (
        <>
          <ChosenImage image={image} />
          <p id={hint} className="app-tool-hint">
            Drag across the image to mark the area to keep, or type it in pixels below.
          </p>
          <RegionStage
            image={image}
            look="crop"
            regions={[crop]}
            onDraw={mark}
            label={`The image, with the area to keep marked: ${regionText(crop)}.`}
            aria-describedby={hint}
            disabled={work.busy !== undefined}
          />
          <RegionFields
            legend="Area to keep"
            image={image}
            region={crop}
            onChange={mark}
            disabled={work.busy !== undefined}
          />
          <div className="app-tool-actions">
            <Button onClick={() => mark(wholeImage(image))} disabled={work.busy !== undefined}>
              Select the whole image
            </Button>
            <Button variant="primary" onClick={save} disabled={work.busy !== undefined}>
              Crop image
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
