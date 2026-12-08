import { Button, SegmentedControl, TextField } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import { allPages, outputName, pageCountText, parsePageList } from "../pdf/pages.ts";
import {
  ChosenFile,
  EditorLink,
  PdfDropZone,
  useChosenPdf,
  usePdfWork,
  WorkStatus,
} from "../pdf/ui.tsx";
import { rotatePages, type Turn } from "./logic.ts";

const TURNS = [
  { value: "right", label: "Right, 90°" },
  { value: "left", label: "Left, 90°" },
  { value: "half", label: "Upside down, 180°" },
] as const;

export default function RotatePdf() {
  const work = usePdfWork();
  const [pdf, choose] = useChosenPdf(work);
  const [turn, setTurn] = useState<Turn>("right");
  const [pages, setPages] = useState("");
  const hint = useId();

  function rotate() {
    if (!pdf) return;
    // Every page, unless some are listed.
    const list =
      pages.trim() === ""
        ? { ok: true as const, pages: allPages(pdf.pageCount) }
        : parsePageList(pages, pdf.pageCount);
    if (!list.ok) return work.fail(list.error);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.buildPdf(
          { a: pdf.file },
          { pages: rotatePages("a", pdf.pageCount, list.pages, turn) },
          onProgress,
          signal,
        ),
      )
      .then((blob) => {
        if (blob) {
          work.finish({
            blob,
            name: outputName(pdf.file.name, "rotated"),
            pageCount: pdf.pageCount,
          });
        }
      });
  }

  return (
    <div className="app-tool-form">
      <PdfDropZone work={work} onFiles={choose} />
      {pdf && (
        <>
          <ChosenFile pdf={pdf} />
          <SegmentedControl label="Turn" value={turn} onValueChange={setTurn} options={TURNS} />
          <TextField
            label="Pages to rotate"
            value={pages}
            onValueChange={setPages}
            placeholder="All pages"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={hint}
          />
          <p id={hint} className="app-tool-hint">
            Leave it empty to turn every page, or list some, such as 1-3, 7. This PDF has{" "}
            {pageCountText(pdf.pageCount)}.
          </p>
          <div className="app-pdf-actions">
            <Button variant="primary" onClick={rotate} disabled={work.busy !== undefined}>
              Rotate pages
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
