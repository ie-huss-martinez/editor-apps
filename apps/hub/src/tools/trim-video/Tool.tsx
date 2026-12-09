import { Button, Field, TextField } from "@hussmartinez/ui/react";
import { useState } from "react";
import { DEFAULT_SETTINGS, type ExportSettings } from "../video/files.ts";
import type { OpenedVideo } from "../video/sdk.ts";
import {
  ChosenVideo,
  EditorLink,
  ExportSettingsControl,
  useChosenVideo,
  useVideoWork,
  VideoDropZone,
  WorkStatus,
} from "../video/ui.tsx";
import { preciseTime, trimCommands, trimmedName, trimRange } from "./logic.ts";

/** What a person typed, kept per video, so a new one starts from its own length. */
interface Typed {
  readonly video: OpenedVideo;
  readonly start: string;
  readonly end: string;
}

export default function TrimVideo() {
  const work = useVideoWork();
  const [video, choose, remove] = useChosenVideo(work);
  const [stored, setStored] = useState<Typed>();
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_SETTINGS);
  const busy = work.busy !== undefined;
  const fps = video ? video.frameRate.num / video.frameRate.den : 1;
  const typed: Typed | undefined =
    video &&
    (stored?.video === video
      ? stored
      : { video, start: "0:00.000", end: preciseTime(video.frames / fps) });

  function type(change: Partial<Omit<Typed, "video">>) {
    if (!typed) return;
    setStored({ ...typed, ...change });
    work.clear();
  }

  function trim() {
    if (!video || !typed) return;
    const range = trimRange(typed.start, typed.end, video.frames, fps);
    if (!range.ok) return work.fail(range.error);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.exportVideo(video, trimCommands(range, video.frames), settings, onProgress, signal),
      )
      .then((made) => {
        if (!made) return;
        work.finish({
          ...made,
          name: trimmedName(video.file.name, made.container),
          seconds: (range.end - range.start) / fps,
          asked: settings.container,
        });
      });
  }

  return (
    <div className="app-tool-form">
      <VideoDropZone work={work} hints={!video} onFiles={choose} />
      {video && typed && (
        <>
          <ChosenVideo video={video} />
          <div className="app-time-fields">
            <Field
              label="Start"
              description="Seconds, such as 10.5, or minutes and seconds, such as 0:10.5"
            >
              <TextField
                value={typed.start}
                onValueChange={(start) => type({ start })}
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            <Field label="End" description="Such as 90 or 1:30">
              <TextField
                value={typed.end}
                onValueChange={(end) => type({ end })}
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
          </div>
          <p className="app-tool-hint">The part between them is kept, to the nearest frame.</p>
          <ExportSettingsControl
            value={settings}
            disabled={busy}
            onValueChange={(value) => {
              setSettings(value);
              work.clear();
            }}
          />
          <div className="app-tool-actions">
            <Button variant="primary" onClick={trim} disabled={busy}>
              Trim video
            </Button>
            <Button onClick={remove}>Remove the video</Button>
          </div>
        </>
      )}
      <WorkStatus work={work} />
      <EditorLink />
    </div>
  );
}
