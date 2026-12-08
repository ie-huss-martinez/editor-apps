import { Button, TextField } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import { pageCountText, parsePageList } from "../pdf/pages.ts";
import {
  ChosenFile,
  EditorLink,
  PdfDropZone,
  useChosenPdf,
  usePdfWork,
  WorkStatus,
} from "../pdf/ui.tsx";
import { extractName, extractPages } from "./logic.ts";

export default function SplitPdf() {
  const work = usePdfWork();
  const [pdf, choose] = useChosenPdf(work);
  const [pages, setPages] = useState("");
  const hint = useId();

  function extract() {
    if (!pdf) return;
    const list = parsePageList(pages, pdf.pageCount);
    if (!list.ok) return work.fail(list.error);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.buildPdf({ a: pdf.file }, { pages: extractPages("a", list.pages) }, onProgress, signal),
      )
      .then((blob) => {
        if (blob) {
          work.finish({
            blob,
            name: extractName(pdf.file.name, list.pages),
            pageCount: list.pages.length,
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
            label="Pages to extract"
            value={pages}
            onValueChange={setPages}
            placeholder={`1-${pdf.pageCount}`}
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={hint}
          />
          <p id={hint} className="app-tool-hint">
            Page numbers and ranges, such as 1-3, 7. This PDF has {pageCountText(pdf.pageCount)}.
          </p>
          <div className="app-pdf-actions">
            <Button variant="primary" onClick={extract} disabled={work.busy !== undefined}>
              Extract pages
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
