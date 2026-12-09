import type { AudioSampleFormat } from "@hussmartinez/audio-sdk";
import { Button, TextField } from "@hussmartinez/ui/react";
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
            <TextField
              label="Fade in"
              value={fadeIn}
              onValueChange={(value) => {
                setFadeIn(value);
                work.clear();
              }}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={hint}
            />
            <TextField
              label="Fade out"
              value={fadeOut}
              onValueChange={(value) => {
                setFadeOut(value);
                work.clear();
              }}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={hint}
            />
          </div>
          <p id={hint} className="app-tool-hint">
            How long each fade lasts, in seconds, such as 2.5, or minutes and seconds, such as 0:30.
            0 leaves that end as it is.
          </p>
          <SampleFormatControl
            value={sampleFormat}
            onValueChange={(value) => {
              setSampleFormat(value);
              work.clear();
            }}
          />
          <div className="app-tool-actions">
            <Button variant="primary" onClick={fade} disabled={work.busy !== undefined}>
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
