import { Button, SegmentedControl } from "@hussmartinez/ui/react";
import { useState } from "react";
import { DEFAULT_SETTINGS, type ExportSettings, sizeText } from "../video/files.ts";
import {
  ChosenVideo,
  EditorLink,
  ExportSettingsControl,
  useChosenVideo,
  useVideoWork,
  VideoDropZone,
  WorkStatus,
} from "../video/ui.tsx";
import { rotateCommands, rotatedName, TURNS, type Turn, turnedSize } from "./logic.ts";

export default function RotateVideo() {
  const work = useVideoWork();
  const [video, choose, remove] = useChosenVideo(work);
  const [turn, setTurn] = useState<Turn>("90");
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_SETTINGS);
  const busy = work.busy !== undefined;

  function rotate() {
    if (!video) return;
    const commands = rotateCommands(video.clipKey, video.transform, video.output, turn);
    void work
      .run("building", (sdk, signal, onProgress) =>
        sdk.exportVideo(video, commands, settings, onProgress, signal),
      )
      .then((made) => {
        if (!made) return;
        work.finish({
          ...made,
          name: rotatedName(video.file.name, made.container),
          seconds: video.frames / (video.frameRate.num / video.frameRate.den),
          asked: settings.container,
        });
      });
  }

  const turned = video && turnedSize(video, turn);
  return (
    <div className="app-tool-form">
      <VideoDropZone work={work} hints={!video} onFiles={choose} />
      {video && turned && (
        <>
          <ChosenVideo video={video} />
          <SegmentedControl
            label="Turn"
            value={turn}
            onValueChange={(value) => {
              setTurn(value);
              work.clear();
            }}
            options={TURNS.map((option) => ({ ...option, disabled: busy }))}
          />
          <p className="app-tool-hint">
            The new video will be {sizeText(turned.width, turned.height)}, turned{" "}
            {TURNS.find(({ value }) => value === turn)?.label}.
          </p>
          <ExportSettingsControl
            value={settings}
            disabled={busy}
            onValueChange={(value) => {
              setSettings(value);
              work.clear();
            }}
          />
          <div className="app-tool-actions">
            <Button variant="primary" onClick={rotate} disabled={busy}>
              Rotate video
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
