import { Button, TextField } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import { outputName, pageCountText, parsePageList } from "../pdf/pages.ts";
import {
  ChosenFile,
  EditorLink,
  PdfDropZone,
  useChosenPdf,
  usePdfWork,
  WorkStatus,
} from "../pdf/ui.tsx";
import { keepPages } from "./logic.ts";

export default function DeletePdfPages() {
  const work = usePdfWork();
  const [pdf, choose] = useChosenPdf(work);
  const [pages, setPages] = useState("");
  const hint = useId();

  function remove() {
    if (!pdf) return;
    const list = parsePageList(pages, pdf.pageCount);
    if (!list.ok) return work.fail(list.error);
    const kept = keepPages("a", pdf.pageCount, list.pages);
    if (!kept.ok) return work.fail(kept.error);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.buildPdf({ a: pdf.file }, { pages: kept.pages }, onProgress, signal),
      )
      .then((blob) => {
        if (blob) {
          work.finish({
            blob,
            name: outputName(pdf.file.name, "edited"),
            pageCount: kept.pages.length,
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
          <TextField
            label="Pages to delete"
            value={pages}
            onValueChange={setPages}
            placeholder="2, 5-6"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={hint}
          />
          <p id={hint} className="app-tool-hint">
            Page numbers and ranges, such as 2, 5-6. This PDF has {pageCountText(pdf.pageCount)}.
          </p>
          <div className="app-pdf-actions">
            <Button variant="primary" onClick={remove} disabled={work.busy !== undefined}>
              Delete pages
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
