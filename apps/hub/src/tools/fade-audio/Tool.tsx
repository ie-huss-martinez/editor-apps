import type { AudioSampleFormat } from "@hussmartinez/audio-sdk";
import { Button, Field, TextField } from "@hussmartinez/ui/react";
import { useId, useState } from "react";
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
import { fadeCommands, fadedName, fadeLengths } from "./logic.ts";

export default function FadeAudio() {
  const work = useAudioWork();
  const [recording, choose] = useChosenRecording(work);
  const [fadeIn, setFadeIn] = useState("2");
  const [fadeOut, setFadeOut] = useState("2");
  const [sampleFormat, setSampleFormat] = useState<AudioSampleFormat>("pcm16");
  const hint = useId();
  // Settings hold while a file is read or made: the work uses them as they were.
  const busy = work.busy !== undefined;

  function fade() {
    if (!recording) return;
    const fades = fadeLengths(fadeIn, fadeOut, recording.frames, recording.sampleRate);
    if (!fades.ok) return work.fail(fades.error);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.exportRecording(
          recording,
          fadeCommands(recording.clipKey, fades),
          sampleFormat,
          onProgress,
          signal,
        ),
      )
      .then((blob) => {
        if (!blob) return;
        work.finish({
          blob,
          name: fadedName(recording.file.name),
          seconds: recording.frames / recording.sampleRate,
          sampleFormat,
        });
      });
  }

  return (
    <div className="app-tool-form">
      <AudioDropZone work={work} onFiles={choose} />
      {!recording && <FormatsHint />}
      {recording && (
        <>
          <ChosenRecording recording={recording} />
          <div className="app-time-fields">
            <Field label="Fade in">
              {(control) => (
                <TextField
                  id={control.id}
                  value={fadeIn}
                  onValueChange={(value) => {
                    setFadeIn(value);
                    work.clear();
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={hint}
                  disabled={busy}
                />
              )}
            </Field>
            <Field label="Fade out">
              {(control) => (
                <TextField
                  id={control.id}
                  value={fadeOut}
                  onValueChange={(value) => {
                    setFadeOut(value);
                    work.clear();
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby={hint}
                  disabled={busy}
                />
              )}
            </Field>
          </div>
          <p id={hint} className="app-tool-hint">
            How long each fade lasts, in seconds, such as 2.5, or minutes and seconds, such as 0:30.
            0 leaves that end as it is.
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
            <Button variant="primary" onClick={fade} disabled={busy}>
              Fade audio
            </Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
