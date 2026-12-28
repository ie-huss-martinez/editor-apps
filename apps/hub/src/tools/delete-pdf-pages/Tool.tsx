import { TextField } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import { PdfAddMore, PdfFileLine, PdfFlow, PdfPrimaryAction } from "../pdf/flow.tsx";
import { PdfCard, PdfGrid } from "../pdf/grid.tsx";
import {
  allPages,
  listedPages,
  outputName,
  pageCountText,
  parsePageList,
  togglePageInList,
} from "../pdf/pages.ts";
import { PdfThumb } from "../pdf/thumb.tsx";
import { useChosenPdf, usePdfWork } from "../pdf/ui.tsx";
import { keepPages } from "./logic.ts";

export default function DeletePdfPages() {
  const work = usePdfWork();
  const [pdf, chooseFile] = useChosenPdf(work);
  const [pages, setPages] = useState("");
  const hint = useId();

  function choose(files: File[]) {
    setPages("");
    chooseFile(files);
  }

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

  const count = pdf?.pageCount ?? 0;
  const pageIds = allPages(count).map(String);
  const marked = pdf ? listedPages(pages, count) : new Set<number>();
  const toggle = (page: number) => setPages(togglePageInList(pages, count, page));

  return (
    <PdfFlow
      slug="delete-pdf-pages"
      work={work}
      hasFiles={pdf !== undefined}
      onFiles={choose}
      panelTitle="Delete pages"
      grid={
        pdf && (
          <PdfGrid
            label="Pages of the PDF"
            hint="Arrow keys move between the pages. Space marks or unmarks a page for deletion."
            ids={pageIds}
            nameOf={(id) => `Page ${id}`}
          >
            {pageIds.map((id, index) => (
              <PdfCard
                key={id}
                id={id}
                label={`Delete page ${index + 1}`}
                thumb={<PdfThumb thumbs={pdf.thumbs} pageIndex={index} />}
                caption={index + 1}
                detail={marked.has(index + 1) ? "To delete" : undefined}
                checked={marked.has(index + 1)}
                tone="delete"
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
              Pick the pages to delete, or type them below.
              {marked.size > 0 && ` ${marked.size} of ${pageCountText(pdf.pageCount)} marked.`}
            </p>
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
            <PdfPrimaryAction onClick={remove} disabled={work.busy !== undefined}>
              Delete pages
            </PdfPrimaryAction>
            <PdfAddMore work={work} multiple={false} onFiles={choose} />
          </>
        )
      }
    />
  );
}
