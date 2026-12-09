import type { VideoExportContainer } from "@hussmartinez/video-sdk";
import { videoOutputName } from "../video/files.ts";

/**
 * What Mute Video works out without a browser. The new file has no sound
 * track at all, which video-sdk writes when an export leaves its sound
 * out: not a silent track, which a player would still offer to play.
 */

/** `holiday-muted.mp4` from `holiday.mov`. */
export function mutedName(sourceName: string, container: VideoExportContainer): string {
  return videoOutputName(sourceName, "muted", container);
}
