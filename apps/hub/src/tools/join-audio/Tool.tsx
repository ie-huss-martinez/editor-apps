import type { AudioSampleFormat } from "@hussmartinez/audio-sdk";
import { Button, ReorderableList, ReorderableListItem } from "@hussmartinez/ui/react";
import { useEffect, useRef, useState } from "react";
import { CODEC_NAMES } from "../audio/files.ts";
import type { ProbedRecording } from "../audio/sdk.ts";
import { formatTime } from "../audio/time.ts";
import {
  AudioDropZone,
  EditorLink,
  FormatsHint,
  SampleFormatControl,
  useAudioWork,
  WorkStatus,
} from "../audio/ui.tsx";
import {
  JOINED_NAME,
  MIN_TO_JOIN,
  moveItem,
  selectionAfterRemoval,
  totalSeconds,
} from "./logic.ts";

interface Item {
  readonly id: string;
  readonly recording: ProbedRecording;
}

export default function JoinAudio() {
  const work = useAudioWork();
  const [items, setItems] = useState<readonly Item[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [sampleFormat, setSampleFormat] = useState<AudioSampleFormat>("pcm16");
  const nextId = useRef(0);
  const busy = work.busy !== undefined;
  const selectedIndex = items.findIndex(({ id }) => id === selected);
  // Set when the last recording is removed: the list, and the control that
  // had focus, are gone, so focus goes to the drop zone's button (WCAG 2.4.3).
  const emptied = useRef(false);
  useEffect(() => {
    if (items.length > 0 || !emptied.current) return;
    emptied.current = false;
    work.chooser.current?.focus();
  }, [items, work.chooser]);

  function add(files: File[]) {
    void work
      .run("reading", async (sdk, signal, onProgress) => {
        sdk.checkFileCount(items.length + files.length);
        const probed: Item[] = [];
        for (const [index, file] of files.entries()) {
          probed.push({
            id: `f${nextId.current++}`,
            recording: await sdk.probeRecording(file, signal),
          });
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

  // The list doesn't change while files are read or joined: the work uses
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
    setSelected(selectionAfterRemoval(items, id, selected));
    if (items.length === 1) emptied.current = true;
    setItems((current) => current.filter((item) => item.id !== id));
  }

  function join() {
    const files = items.map(({ recording }) => recording.file);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.joinRecordings(files, sampleFormat, onProgress, signal),
      )
      .then((joined) => {
        if (joined) {
          work.finish({
            blob: joined.blob,
            name: JOINED_NAME,
            seconds: joined.seconds,
            sampleFormat,
          });
        }
      });
  }

  return (
    <div className="app-tool-form">
      <AudioDropZone work={work} multiple onFiles={add} />
      {items.length === 0 && <FormatsHint />}
      {items.length > 0 && (
        <>
          <ReorderableList
            label="Recordings to join, in order"
            selectedId={selected}
            onSelectedChange={setSelected}
            onMove={move}
            onRemove={remove}
          >
            {items.map(({ id, recording }) => {
              const details = `${formatTime(recording.seconds)}, ${CODEC_NAMES[recording.codec]}`;
              return (
                <ReorderableListItem key={id} id={id} label={`${recording.file.name}, ${details}`}>
                  <span className="app-file-name">{recording.file.name}</span>{" "}
                  <span className="app-file-details">{details}</span>
                </ReorderableListItem>
              );
            })}
          </ReorderableList>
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
          </div>
          <p className="app-tool-hint">
            {`Together about ${formatTime(totalSeconds(items.map(({ recording }) => recording)))}. Each recording follows the one before it, at the first one's sample rate.`}
          </p>
          <SampleFormatControl
            disabled={busy}
            value={sampleFormat}
            onValueChange={(value) => {
              setSampleFormat(value);
              work.clear();
            }}
          />
          <div className="app-tool-actions">
            <Button variant="primary" onClick={join} disabled={busy || items.length < MIN_TO_JOIN}>
              Join {items.length} recordings
            </Button>
          </div>
          {items.length < MIN_TO_JOIN && (
            <p className="app-tool-hint">Add at least one more recording to join.</p>
          )}
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
