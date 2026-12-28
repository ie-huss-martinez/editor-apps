import {
  CodeIcon,
  CropIcon,
  DeleteIcon,
  FadeInIcon,
  FitIcon,
  type IconComponent,
  ImageIcon,
  LayersIcon,
  LoopIcon,
  MutedIcon,
  PageAddIcon,
  PageGridIcon,
  PenIcon,
  PlayIcon,
  RedactIcon,
  RotateLeftIcon,
  RotateRightIcon,
  RouteIcon,
  SkipForwardIcon,
  SplitIcon,
  TrimEndIcon,
  TrimStartIcon,
  VolumeIcon,
} from "@hussmartinez/ui/react";

/**
 * Each tool's icon, from ui's set: inline SVG, drawn in the page's HTML at
 * build time, with no `style` attribute and no image file, so the policy
 * allows them (docs/adr/0013). A tool with none gets {@link FALLBACK_ICON}.
 */
export const TOOL_ICONS: Readonly<Record<string, IconComponent>> = {
  "merge-pdf": PageAddIcon,
  "split-pdf": SplitIcon,
  "rotate-pdf": RotateRightIcon,
  "delete-pdf-pages": DeleteIcon,
  "image-converter": LoopIcon,
  "image-resizer": FitIcon,
  "crop-image": CropIcon,
  "redact-image": RedactIcon,
  "trim-audio": TrimStartIcon,
  "join-audio": RouteIcon,
  "fade-audio": FadeInIcon,
  "trim-video": TrimEndIcon,
  "join-video": SkipForwardIcon,
  "rotate-video": RotateLeftIcon,
  "mute-video": MutedIcon,
  "json-formatter": CodeIcon,
};

export const FALLBACK_ICON: IconComponent = LayersIcon;

/** The icon of an editor on the home page. */
export const EDITOR_ICONS: Readonly<Record<string, IconComponent>> = {
  "PDF Editor": PageGridIcon,
  "Image Editor": ImageIcon,
  "Audio Editor": VolumeIcon,
  "Video Editor": PlayIcon,
  Notes: PenIcon,
};
