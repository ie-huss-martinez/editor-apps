import { Button } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import { type Region, regionText } from "../image/region.ts";
import { RegionFields, RegionStage } from "../image/stage.tsx";
import {
  ChosenImage,
  EditorLink,
  ImageDropZone,
  useChosenImage,
  useImageWork,
  WorkStatus,
} from "../image/ui.tsx";
import { redactCommands, redactedName, startingRegion } from "./logic.ts";

/** What's marked on one image: the areas to cover, and the one being typed. */
interface Marks {
  readonly id: string;
  readonly covers: readonly Region[];
  readonly typed: Region;
}

export default function RedactImage() {
  const work = useImageWork();
  const [image, choose] = useChosenImage(work);
  // The areas belong to the image they were marked on: a new image starts with none.
  const [stored, setStored] = useState<Marks>();
  const hint = useId();
  const marks: Marks | undefined =
    image &&
    (stored?.id === image.id ? stored : { id: image.id, covers: [], typed: startingRegion(image) });
  const busy = work.busy !== undefined;

  function update(change: Partial<Omit<Marks, "id">>) {
    if (!marks) return;
    setStored({ ...marks, ...change });
    work.clear();
  }

  function save() {
    if (!image || !marks || marks.covers.length === 0) return;
    const { covers } = marks;
    void work
      .run("building", (engine, signal, onProgress) =>
        engine.exportInKeptFormat(image, redactCommands(covers), onProgress, signal),
      )
      .then((made) => {
        if (!made) return;
        work.finish({
          blob: made.blob,
          name: redactedName(image.file.name, made.type),
          type: made.type,
          width: image.width,
          height: image.height,
          ...(made.fellBack ? { note: "as a PNG, since this browser can't write WebP" } : {}),
        });
      });
  }

  const count = marks?.covers.length ?? 0;
  return (
    <div className="app-tool-form">
      <ImageDropZone work={work} onFiles={choose} />
      {image && marks && (
        <>
          <ChosenImage image={image} />
          <p id={hint} className="app-tool-hint">
            Drag across the image to cover an area in black, or type an area in pixels below and add
            it. Covered pixels are replaced in the new image, so they can't be recovered from it.
          </p>
          <RegionStage
            image={image}
            look="redact"
            regions={marks.covers}
            onDraw={(region) => update({ covers: [...marks.covers, region] })}
            label={`The image, with ${count === 1 ? "1 area" : `${count} areas`} to cover in black.`}
            aria-describedby={hint}
          />
          <RegionFields
            legend="Area to cover"
            image={image}
            region={marks.typed}
            onChange={(typed) => update({ typed })}
          />
          <div className="app-tool-actions">
            <Button
              onClick={() => update({ covers: [...marks.covers, marks.typed] })}
              disabled={busy}
            >
              Add this area
            </Button>
          </div>
          {count > 0 && (
            <ol className="app-region-list" aria-label="Areas to cover">
              {marks.covers.map((region, index) => (
                // The areas have no identity but their place in the list.
                // biome-ignore lint/suspicious/noArrayIndexKey: an area is only ever removed, never moved.
                <li key={index} className="app-region-item">
                  <span>{regionText(region)}</span>
                  <Button
                    size="small"
                    aria-label={`Remove area ${index + 1}`}
                    disabled={busy}
                    onClick={() =>
                      update({ covers: marks.covers.filter((_, other) => other !== index) })
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
          )}
          <div className="app-tool-actions">
            <Button variant="primary" onClick={save} disabled={busy || count === 0}>
              Redact image
            </Button>
          </div>
          {count === 0 && <p className="app-tool-hint">Mark at least one area to cover.</p>}
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
