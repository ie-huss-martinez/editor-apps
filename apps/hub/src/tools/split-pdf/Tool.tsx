import { TextField } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import { PdfAddMore, PdfFileLine, PdfFlow, PdfPrimaryAction } from "../pdf/flow.tsx";
import { PdfCard, PdfGrid } from "../pdf/grid.tsx";
import {
  allPages,
  listedPages,
  pageCountText,
  parsePageList,
  togglePageInList,
} from "../pdf/pages.ts";
import { PdfThumb } from "../pdf/thumb.tsx";
import { useChosenPdf, usePdfWork } from "../pdf/ui.tsx";
import { extractName, extractPages } from "./logic.ts";

export default function SplitPdf() {
  const work = usePdfWork();
  const [pdf, chooseFile] = useChosenPdf(work);
  const [pages, setPages] = useState("");
  const hint = useId();

  function choose(files: File[]) {
    setPages("");
    chooseFile(files);
  }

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

  const count = pdf?.pageCount ?? 0;
  const pageIds = allPages(count).map(String);
  const chosen = pdf ? listedPages(pages, count) : new Set<number>();
  const toggle = (page: number) => setPages(togglePageInList(pages, count, page));

  return (
    <PdfFlow
      slug="split-pdf"
      work={work}
      hasFiles={pdf !== undefined}
      onFiles={choose}
      panelTitle="Split PDF"
      grid={
        pdf && (
          <PdfGrid
            label="Pages of the PDF"
            hint="Arrow keys move between the pages. Space picks or drops a page."
            ids={pageIds}
            nameOf={(id) => `Page ${id}`}
          >
            {pageIds.map((id, index) => (
              <PdfCard
                key={id}
                id={id}
                label={`Extract page ${index + 1}`}
                thumb={<PdfThumb thumbs={pdf.thumbs} pageIndex={index} />}
                caption={index + 1}
                checked={chosen.has(index + 1)}
                onToggle={() => toggle(index + 1)}
              />
            ))}
          </PdfGrid>
        )
      }
      panel={
        pdf && (
          <>
            <PdfFileLine pdf={pdf} />
            <p className="app-tool-hint">
              Pick the pages to keep in the new PDF, or type them below.
            </p>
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
            <PdfPrimaryAction onClick={extract} disabled={work.busy !== undefined}>
              Split PDF
            </PdfPrimaryAction>
            <PdfAddMore work={work} multiple={false} onFiles={choose} />
          </>
        )
      }
    />
  );
}
