import { Button, ReorderableList, ReorderableListItem } from "@hussmartinez/ui/react";
import { useRef, useState } from "react";
import { pageCountText } from "../pdf/pages.ts";
import type { OpenedPdf } from "../pdf/sdk.ts";
import { EditorLink, PdfDropZone, ToolError, usePdfWork, WorkStatus } from "../pdf/ui.tsx";
import { MERGED_NAME, mergePages, moveItem, selectionAfterRemoval } from "./logic.ts";

interface Item {
  readonly id: string;
  readonly pdf: OpenedPdf;
}

export default function MergePdf() {
  const work = usePdfWork();
  const [items, setItems] = useState<readonly Item[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const nextId = useRef(0);
  const busy = work.busy !== undefined;
  const selectedIndex = items.findIndex(({ id }) => id === selected);

  function add(files: File[]) {
    void work
      .run("reading", async (sdk, signal) => {
        sdk.checkFileCount(items.length + files.length);
        const opened: Item[] = [];
        for (const file of files) {
          try {
            opened.push({ id: `f${nextId.current++}`, pdf: await sdk.openPdf(file, signal) });
          } catch (error) {
            // Name the file that failed, as text only.
            if (signal.aborted) throw error;
            throw new ToolError(`${file.name}: ${sdk.errorText(error)}`);
          }
        }
        return opened;
      })
      .then((opened) => {
        if (!opened) return;
        setItems((current) => [...current, ...opened]);
        setSelected((current) => current ?? opened[0]?.id ?? null);
      });
  }

  // The list doesn't change while files are read or merged: the work uses
  // the list as it was when it started. The list's keys and the buttons
  // both come here.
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
    setSelected(selectionAfterRemoval(items, id, selected));
    setItems((current) => current.filter((item) => item.id !== id));
  }

  function merge() {
    const sources = items.map(({ id, pdf }) => ({ id, pageCount: pdf.pageCount }));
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

  return (
    <div className="app-tool-form">
      <PdfDropZone work={work} multiple onFiles={add} />
      {items.length > 0 && (
        <>
          <ReorderableList
            label="PDFs to merge, in order"
            selectedId={selected}
            onSelectedChange={setSelected}
            onMove={move}
            onRemove={remove}
          >
            {items.map(({ id, pdf }) => (
              <ReorderableListItem
                key={id}
                id={id}
                label={`${pdf.file.name}, ${pageCountText(pdf.pageCount)}`}
              >
                <span className="app-pdf-file-name">{pdf.file.name}</span>{" "}
                <span className="app-pdf-file-pages">{pageCountText(pdf.pageCount)}</span>
              </ReorderableListItem>
            ))}
          </ReorderableList>
          <div className="app-pdf-actions">
            <Button
              aria-keyshortcuts="Alt+ArrowUp"
              disabled={busy || selectedIndex <= 0}
              onClick={() => selected && move(selected, selectedIndex - 1)}
            >
              Move up
            </Button>
            <Button
              aria-keyshortcuts="Alt+ArrowDown"
              disabled={busy || selectedIndex < 0 || selectedIndex >= items.length - 1}
              onClick={() => selected && move(selected, selectedIndex + 1)}
            >
              Move down
            </Button>
            <Button
              aria-keyshortcuts="Delete"
              disabled={busy || selectedIndex < 0}
              onClick={() => selected && remove(selected)}
            >
              Remove
            </Button>
          </div>
          <div className="app-pdf-actions">
            <Button variant="primary" onClick={merge} disabled={busy || items.length < 2}>
              Merge {items.length} PDFs
            </Button>
          </div>
          {items.length < 2 && <p className="app-tool-hint">Add at least one more PDF to merge.</p>}
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
