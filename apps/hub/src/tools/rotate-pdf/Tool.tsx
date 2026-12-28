import { Button, IconButton, RotateLeftIcon, RotateRightIcon } from "@hussmartinez/ui/react";
import { useState } from "react";
import { PdfAddMore, PdfFileLine, PdfFlow, PdfPrimaryAction } from "../pdf/flow.tsx";
import { PdfCard, PdfGrid } from "../pdf/grid.tsx";
import { allPages, outputName, pageCountText, type Turn, turnBy } from "../pdf/pages.ts";
import { PdfThumb } from "../pdf/thumb.tsx";
import { useChosenPdf, usePdfWork } from "../pdf/ui.tsx";
import { rotatePages, turnedCount } from "./logic.ts";

export default function RotatePdf() {
  const work = usePdfWork();
  const [pdf, chooseFile] = useChosenPdf(work);
  // Each page's turn, from the first page; a page past the end has none.
  const [turns, setTurns] = useState<readonly Turn[]>([]);
  const busy = work.busy !== undefined;
  const count = pdf?.pageCount ?? 0;
  const pageIds = allPages(count).map(String);
  const turned = turnedCount(turns);

  function choose(files: File[]) {
    setTurns([]);
    chooseFile(files);
  }

  /** Turns one page, or every page when `page` is left out. */
  function turn(degrees: number, page?: number) {
    if (busy) return;
    setTurns((current) =>
      Array.from({ length: count }, (_, index) => {
        const was = current[index] ?? 0;
        return page === undefined || page === index ? turnBy(was, degrees) : was;
      }),
    );
  }

  function rotate() {
    if (!pdf) return;
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.buildPdf(
          { a: pdf.file },
          { pages: rotatePages("a", turns, pdf.pageCount) },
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
    <PdfFlow
      slug="rotate-pdf"
      work={work}
      hasFiles={pdf !== undefined}
      onFiles={choose}
      panelTitle="Rotate PDF"
      grid={
        pdf && (
          <PdfGrid
            label="Pages of the PDF"
            hint="Arrow keys move between the pages. Tab reaches a page's turn buttons."
            ids={pageIds}
            nameOf={(id) => `Page ${id}`}
          >
            {pageIds.map((id, index) => {
              const page = index + 1;
              const own = turns[index] ?? 0;
              return (
                <PdfCard
                  key={id}
                  id={id}
                  label={own === 0 ? `Page ${page}` : `Page ${page}, turned ${own}°`}
                  name={`page ${page}`}
                  thumb={<PdfThumb thumbs={pdf.thumbs} pageIndex={index} rotation={own} />}
                  caption={page}
                  detail={own === 0 ? undefined : `${own}°`}
                  actions={(tabIndex) => (
                    <>
                      <IconButton
                        label={`Turn page ${page} left`}
                        icon={<RotateLeftIcon />}
                        size="small"
                        variant="quiet"
                        tabIndex={tabIndex}
                        disabled={busy}
                        onClick={() => turn(-90, index)}
                      />
                      <IconButton
                        label={`Turn page ${page} right`}
                        icon={<RotateRightIcon />}
                        size="small"
                        variant="quiet"
                        tabIndex={tabIndex}
                        disabled={busy}
                        onClick={() => turn(90, index)}
                      />
                    </>
                  )}
                />
              );
            })}
          </PdfGrid>
        )
      }
      panel={
        pdf && (
          <>
            <PdfFileLine pdf={pdf} />
            <p className="app-tool-hint">
              Turn the pages one by one with the buttons on each, or all at once.
            </p>
            <div className="app-pdf-actions">
              <Button disabled={busy} startIcon={<RotateLeftIcon />} onClick={() => turn(-90)}>
                Turn all left
              </Button>
              <Button disabled={busy} startIcon={<RotateRightIcon />} onClick={() => turn(90)}>
                Turn all right
              </Button>
              <Button variant="quiet" disabled={busy || turned === 0} onClick={() => setTurns([])}>
                Reset
              </Button>
            </div>
            <PdfPrimaryAction onClick={rotate} disabled={busy || turned === 0}>
              Rotate PDF
            </PdfPrimaryAction>
            <p className="app-tool-hint">
              {turned === 0
                ? "Turn at least one page."
                : `${pageCountText(turned)} turned of ${pageCountText(pdf.pageCount)}.`}
            </p>
            <PdfAddMore work={work} multiple={false} onFiles={choose} />
          </>
        )
      }
    />
  );
}
