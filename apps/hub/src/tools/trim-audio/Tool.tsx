import type { AudioSampleFormat } from "@hussmartinez/audio-sdk";
import { Button, Field, TextField } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
import type { OpenedRecording } from "../audio/sdk.ts";
import { formatTime } from "../audio/time.ts";
import {
  AudioDropZone,
  ChosenRecording,
  EditorLink,
  FormatsHint,
  SampleFormatControl,
  useAudioWork,
  useChosenRecording,
  WorkStatus,
} from "../audio/ui.tsx";
import { trimCommands, trimmedName, trimRange } from "./logic.ts";

/** What a person typed, kept per recording, so a new one starts from its own length. */
interface Typed {
  readonly recording: OpenedRecording;
  readonly start: string;
  readonly end: string;
}

export default function TrimAudio() {
  const work = useAudioWork();
  const [recording, choose] = useChosenRecording(work);
  const [stored, setStored] = useState<Typed>();
  const [sampleFormat, setSampleFormat] = useState<AudioSampleFormat>("pcm16");
  const hint = useId();
  // Settings hold while a file is read or made: the work uses them as they were.
  const busy = work.busy !== undefined;
  const typed: Typed | undefined =
    recording &&
    (stored?.recording === recording
      ? stored
      : { recording, start: "0:00", end: formatTime(recording.frames / recording.sampleRate) });

  function type(change: Partial<Omit<Typed, "recording">>) {
    if (!typed) return;
    setStored({ ...typed, ...change });
    work.clear();
  }

  function trim() {
    if (!recording || !typed) return;
    const range = trimRange(typed.start, typed.end, recording.frames, recording.sampleRate);
    if (!range.ok) return work.fail(range.error);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.exportRecording(recording, trimCommands(range), sampleFormat, onProgress, signal),
      )
      .then((blob) => {
        if (!blob) return;
        work.finish({
          blob,
          name: trimmedName(recording.file.name),
          seconds: (range.end - range.start) / recording.sampleRate,
          sampleFormat,
        });
      });
  }

  return (
    <div className="app-tool-form">
      <AudioDropZone work={work} onFiles={choose} />
      {!recording && <FormatsHint />}
      {recording && typed && (
        <>
          <ChosenRecording recording={recording} />
          <div className="app-time-fields">
            <Field label="Start">
              {(control) => (
                <TextField
                  id={control.id}
                  value={typed.start}
                  onValueChange={(start) => type({ start })}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={hint}
                  disabled={busy}
                />
              )}
            </Field>
            <Field label="End">
              {(control) => (
                <TextField
                  id={control.id}
                  value={typed.end}
                  onValueChange={(end) => type({ end })}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={hint}
                  disabled={busy}
                />
              )}
            </Field>
          </div>
          <p id={hint} className="app-tool-hint">
            Times in seconds, such as 90.5, or minutes and seconds, such as 1:30.5. The part between
            them is kept.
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
            <Button variant="primary" onClick={trim} disabled={busy}>
              Trim audio
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
