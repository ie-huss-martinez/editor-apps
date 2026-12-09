import { Button, ReorderableList, ReorderableListItem } from "@hussmartinez/ui/react";
import { useEffect, useRef, useState } from "react";
import { formatTime } from "../audio/time.ts";
import { codecName, DEFAULT_SETTINGS, type ExportSettings, sizeText } from "../video/files.ts";
import type { ProbedVideo } from "../video/sdk.ts";
import {
  EditorLink,
  ExportSettingsControl,
  useVideoWork,
  VideoDropZone,
  WorkStatus,
} from "../video/ui.tsx";
import {
  joinedName,
  MIN_TO_JOIN,
  moveItem,
  selectionAfterRemoval,
  shapeNote,
  totalSeconds,
} from "./logic.ts";

interface Item {
  readonly id: string;
  readonly video: ProbedVideo;
}

/** A listed video's details, as text. */
function details(video: ProbedVideo): string {
  const codec = codecName(video.videoCodec) ?? "video";
  return `${formatTime(video.seconds)}, ${sizeText(video.width, video.height)}, ${codec}, ${video.hasAudio ? "with sound" : "no sound"}`;
}

export default function JoinVideo() {
  const work = useVideoWork();
  const [items, setItems] = useState<readonly Item[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_SETTINGS);
  const nextId = useRef(0);
  const busy = work.busy !== undefined;
  const selectedIndex = items.findIndex(({ id }) => id === selected);
  // Set when the list empties: the list, and the control that had focus,
  // are gone, so focus goes to the drop zone's button once it's enabled.
  const emptied = useRef(false);
  useEffect(() => {
    if (items.length > 0 || busy || !emptied.current) return;
    emptied.current = false;
    work.chooser.current?.focus();
  });

  function add(files: File[]) {
    void work
      .run("reading", async (sdk, signal, onProgress) => {
        sdk.checkFileCount(items.length + files.length);
        const probed: Item[] = [];
        for (const [index, file] of files.entries()) {
          probed.push({ id: `v${nextId.current++}`, video: await sdk.probeVideo(file, signal) });
          onProgress((index + 1) / files.length);
        }
        return probed;
      })
      .then((probed) => {
        if (!probed) return;
        setItems((current) => [...current, ...probed]);
        setSelected((current) => current ?? probed[0]?.id ?? null);
      });
  }

  // The list doesn't change while videos are read or joined: the work uses
  // the list as it was when it started. The list's keys and the buttons
  // both come here.
  function move(id: string, to: number) {
    if (busy) return;
    work.clear();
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
    work.clear();
    const left = items.filter((item) => item.id !== id);
    setSelected(selectionAfterRemoval(items, id, selected));
    setItems(left);
    if (left.length === 0) emptied.current = true;
  }

  /** Stops any work, and empties the list. */
  function removeAll() {
    work.clear();
    setItems([]);
    setSelected(null);
    emptied.current = true;
  }

  function join() {
    const files = items.map(({ video }) => video.file);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.joinVideos(files, settings, onProgress, signal),
      )
      .then((joined) => {
        if (!joined) return;
        work.finish({
          blob: joined.blob,
          container: joined.container,
          size: joined.size,
          name: joinedName(joined.container),
          seconds: joined.seconds,
          asked: settings.container,
          notes: joined.warnings,
        });
      });
  }

  const shape = shapeNote(items.map(({ video }) => video));
  return (
    <div className="app-tool-form">
      <VideoDropZone work={work} multiple hints={items.length === 0} onFiles={add} />
      {items.length > 0 && (
        <>
          <ReorderableList
            label="Videos to join, in order"
            selectedId={selected}
            onSelectedChange={setSelected}
            // While videos are read or joined the list's keys do nothing, so
            // it never waits for a change that isn't coming.
            {...(busy ? {} : { onMove: move, onRemove: remove })}
          >
            {items.map(({ id, video }) => (
              <ReorderableListItem key={id} id={id} label={`${video.file.name}, ${details(video)}`}>
                <span className="app-file-name">{video.file.name}</span>{" "}
                <span className="app-file-details">{details(video)}</span>
              </ReorderableListItem>
            ))}
          </ReorderableList>
          {items.flatMap(({ id, video }) =>
            video.warnings.map((warning) => (
              <p key={`${id} ${warning}`} className="app-tool-hint">
                {`${video.file.name}: ${warning}`}
              </p>
            )),
          )}
          <div className="app-tool-actions">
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
            <Button onClick={removeAll}>Remove all</Button>
          </div>
          <p className="app-tool-hint">
            {`Together about ${formatTime(totalSeconds(items.map(({ video }) => video)))}. Each video follows the one before it, at the first one's size and frame rate.`}
          </p>
          {shape && <p className="app-tool-hint">{shape}</p>}
          <ExportSettingsControl
            value={settings}
            disabled={busy}
            onValueChange={(value) => {
              setSettings(value);
              work.clear();
            }}
          />
          <div className="app-tool-actions">
            <Button variant="primary" onClick={join} disabled={busy || items.length < MIN_TO_JOIN}>
              Join {items.length} videos
            </Button>
          </div>
          {items.length < MIN_TO_JOIN && (
            <p className="app-tool-hint">Add at least one more video to join.</p>
          )}
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
