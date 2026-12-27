import type {
  SetOutputCommand,
  SetTransformCommand,
  VideoExportContainer,
  VideoPlanOutput,
  VideoRotation,
  VideoTransform,
} from "@hussmartinez/video-sdk";
import { videoOutputName } from "../video/files.ts";

/** The turns a person can choose, clockwise, as video-sdk counts them. */
export const TURNS = [
  { value: "90", label: "90° clockwise" },
  { value: "180", label: "180°" },
  { value: "270", label: "90° anticlockwise" },
] as const satisfies readonly { value: `${VideoRotation}`; label: string }[];

export type Turn = (typeof TURNS)[number]["value"];

/** A quarter turn, from what the person chose. */
export function rotationOf(turn: Turn): VideoRotation {
  return Number(turn) as VideoRotation;
}

/**
 * The edits that turn a video of one clip, as video-sdk takes them: the
 * clip's rotation goes up by the turn, keeping its crop and fit, and for a
 * quarter turn the output's width and height swap, so the turned picture
 * fills it with no bars. Both apply as one step.
 */
export function rotateCommands(
  clipKey: string,
  transform: VideoTransform,
  output: VideoPlanOutput,
  turn: Turn,
): (SetOutputCommand | SetTransformCommand)[] {
  const rotation = rotationOf(turn);
  const turned: SetTransformCommand = {
    type: "video.setTransform",
    keys: [clipKey],
    transform: { ...transform, rotation: ((transform.rotation + rotation) % 360) as VideoRotation },
  };
  if (rotation === 180) return [turned];
  return [
    { type: "video.setOutput", output: { ...output, width: output.height, height: output.width } },
    turned,
  ];
}

/** The turned video's size, as it'll be shown. */
export function turnedSize(
  size: { readonly width: number; readonly height: number },
  turn: Turn,
): { readonly width: number; readonly height: number } {
  return turn === "180" ? size : { width: size.height, height: size.width };
}

/** `holiday-rotated.mp4` from `holiday.mov`. */
export function rotatedName(sourceName: string, container: VideoExportContainer): string {
  return videoOutputName(sourceName, "rotated", container);
}
