import { IconButton, RotateLeftIcon, RotateRightIcon } from "@hussmartinez/ui/react";
import { useEffect, useRef, useState } from "react";
import { PdfAddMore, PdfFlow, PdfPrimaryAction } from "../pdf/flow.tsx";
import { PdfCard, PdfGrid } from "../pdf/grid.tsx";
import { pageCountText, type Turn, turnBy } from "../pdf/pages.ts";
import type { OpenedPdf } from "../pdf/sdk.ts";
import { PdfThumb } from "../pdf/thumb.tsx";
import { ToolError, usePdfWork } from "../pdf/ui.tsx";
import { MERGED_NAME, mergePages, moveItem } from "./logic.ts";

interface Item {
  readonly id: string;
  readonly pdf: OpenedPdf;
  readonly turn: Turn;
}

export default function MergePdf() {
  const work = usePdfWork();
  const [items, setItems] = useState<readonly Item[]>([]);
  const nextId = useRef(0);
  const busy = work.busy !== undefined;

  // The files still listed when the tool goes free their thumbnails' documents.
  const listed = useRef(items);
  useEffect(() => {
    listed.current = items;
  }, [items]);
  useEffect(
    () => () => {
      for (const { pdf } of listed.current) pdf.thumbs.release();
    },
    [],
  );

  function add(files: File[]) {
    void work
      .run("reading", async (sdk, signal) => {
        sdk.checkFileCount(items.length + files.length);
        const opened: Item[] = [];
        for (const file of files) {
          try {
            opened.push({
              id: `f${nextId.current++}`,
              pdf: await sdk.openPdf(file, signal),
              turn: 0,
            });
          } catch (error) {
            // Name the file that failed, as text only.
            if (signal.aborted) throw error;
            throw new ToolError(`${file.name}: ${sdk.errorText(error)}`);
          }
        }
        return opened;
      })
      .then((opened) => {
        if (opened) setItems((current) => [...current, ...opened]);
      });
  }

  // The list doesn't change while files are read or merged: the work uses
  // the list as it was when it started. The grid's keys, buttons and
  // dragging all come here.
  function move(id: string, to: number) {
    if (busy) return;
    setItems((current) =>
      moveItem(
        current,
        current.findIndex((item) => item.id === id),
        to,
      ),
    );
  }

  function remove(id: string) {
    if (busy) return;
    items.find((item) => item.id === id)?.pdf.thumbs.release();
    setItems((current) => current.filter((item) => item.id !== id));
  }

  function turn(id: string, degrees: number) {
    if (busy) return;
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, turn: turnBy(item.turn, degrees) } : item,
      ),
    );
  }

  function merge() {
    const sources = items.map(({ id, pdf, turn: turned }) => ({
      id,
      pageCount: pdf.pageCount,
      turn: turned,
    }));
    const files = Object.fromEntries(items.map(({ id, pdf }) => [id, pdf.file]));
    const pages = mergePages(sources);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.buildPdf(files, { pages }, onProgress, signal),
      )
      .then((blob) => {
        if (blob) work.finish({ blob, name: MERGED_NAME, pageCount: pages.length });
      });
  }

  const nameOf = (id: string) => items.find((item) => item.id === id)?.pdf.file.name ?? "File";

  return (
    <PdfFlow
      slug="merge-pdf"
      work={work}
      multiple
      hasFiles={items.length > 0}
      onFiles={add}
      panelTitle="Merge PDF"
      grid={
        <PdfGrid
          label="PDFs to merge, in order"
          hint="Arrow keys move between the files. Alt with an arrow key moves the file. Delete removes it."
          ids={items.map(({ id }) => id)}
          nameOf={nameOf}
          onMove={move}
          onRemove={remove}
          disabled={busy}
        >
          {items.map(({ id, pdf, turn: turned }) => (
            <PdfCard
              key={id}
              id={id}
              label={`${pdf.file.name}, ${pageCountText(pdf.pageCount)}`}
              name={pdf.file.name}
              thumb={<PdfThumb thumbs={pdf.thumbs} pageIndex={0} rotation={turned} />}
              caption={pdf.file.name}
              detail={pageCountText(pdf.pageCount)}
              actions={(tabIndex) => (
                <>
                  <IconButton
                    label={`Turn ${pdf.file.name} left`}
                    icon={<RotateLeftIcon />}
                    size="small"
                    variant="quiet"
                    tabIndex={tabIndex}
                    disabled={busy}
                    onClick={() => turn(id, -90)}
                  />
                  <IconButton
                    label={`Turn ${pdf.file.name} right`}
                    icon={<RotateRightIcon />}
                    size="small"
                    variant="quiet"
                    tabIndex={tabIndex}
                    disabled={busy}
                    onClick={() => turn(id, 90)}
                  />
                </>
              )}
            />
          ))}
        </PdfGrid>
      }
      panel={
        <>
          <p className="app-tool-hint">
            Put the PDFs in the order you want: drag them, or use the arrow buttons.
          </p>
          <PdfAddMore work={work} multiple onFiles={add} />
          <PdfPrimaryAction onClick={merge} disabled={busy || items.length < 2}>
            Merge PDF
          </PdfPrimaryAction>
          {items.length < 2 && <p className="app-tool-hint">Add at least one more PDF to merge.</p>}
        </>
      }
    />
  );
}
