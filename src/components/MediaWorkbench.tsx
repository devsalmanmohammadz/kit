"use client";

import type { Tool } from "@/lib/tools";
import MediaAudioSynthWorkbench from "./MediaAudioSynthWorkbench";
import MediaAudioWorkbench from "./MediaAudioWorkbench";
import MediaGifWorkbench from "./MediaGifWorkbench";
import MediaRecorderWorkbench from "./MediaRecorderWorkbench";
import MediaVideoWorkbench from "./MediaVideoWorkbench";

const AUDIO_SYNTH_SLUGS = new Set([
  "tone-generator",
  "noise-generator",
  "frequency-sweep",
  "binaural-beats",
  "dtmf-generator",
  "metronome",
]);

const RECORDER_SLUGS = new Set([
  "voice-recorder",
  "webcam-recorder",
  "screen-recorder",
  "webcam-photo",
]);

const GIF_SLUGS = new Set([
  "gif-maker",
  "gif-maker-media",
  "gif-frames",
  "video-to-gif",
]);

const VIDEO_SLUGS = new Set([
  "video-inspector",
  "video-frames",
  "video-thumbnails",
  "video-trim",
  "video-crop",
  "video-resize",
  "video-compress",
  "mute-video",
  "video-rotate",
  "video-speed",
  "video-converter",
]);

export default function MediaWorkbench({ tool }: { tool: Tool }) {
  if (AUDIO_SYNTH_SLUGS.has(tool.slug)) {
    return <MediaAudioSynthWorkbench tool={tool} />;
  }
  if (RECORDER_SLUGS.has(tool.slug)) {
    return <MediaRecorderWorkbench tool={tool} />;
  }
  if (GIF_SLUGS.has(tool.slug)) {
    return <MediaGifWorkbench tool={tool} />;
  }
  if (VIDEO_SLUGS.has(tool.slug)) {
    return <MediaVideoWorkbench tool={tool} />;
  }
  return <MediaAudioWorkbench tool={tool} />;
}
