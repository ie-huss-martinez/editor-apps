import { Button } from "@hussmartinez/ui/react";
import { useState } from "react";
import { DEFAULT_SETTINGS, type ExportSettings } from "../video/files.ts";
import {
  ChosenVideo,
  EditorLink,
  ExportSettingsControl,
  useChosenVideo,
  useVideoWork,
  VideoDropZone,
  WorkStatus,
} from "../video/ui.tsx";
import { mutedName } from "./logic.ts";

export default function MuteVideo() {
  const work = useVideoWork();
  const [video, choose, remove] = useChosenVideo(work);
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_SETTINGS);
  const busy = work.busy !== undefined;

  function mute() {
    if (!video) return;
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.exportVideo(video, [], { ...settings, audio: "omit" }, onProgress, signal),
      )
      .then((made) => {
        if (!made) return;
        work.finish({
          ...made,
          name: mutedName(video.file.name, made.container),
          seconds: video.frames / (video.frameRate.num / video.frameRate.den),
          asked: settings.container,
        });
      });
  }

  return (
    <div className="app-tool-form">
      <VideoDropZone work={work} hints={!video} onFiles={choose} />
      {video && (
        <>
          <ChosenVideo video={video} />
          <p className="app-tool-hint">
            {video.audio
              ? "The new video has no sound track at all, not a silent one."
              : "This browser finds no sound in this video that it plays. The new video has no sound track at all."}
          </p>
          <ExportSettingsControl
            value={settings}
            disabled={busy}
            withSound={false}
            onValueChange={(value) => {
              setSettings(value);
              work.clear();
            }}
          />
          <div className="app-tool-actions">
            <Button variant="primary" onClick={mute} disabled={busy}>
              Remove the sound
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
