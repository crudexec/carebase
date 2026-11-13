"use client";

import { ExternalLink, Play } from "lucide-react";
import { getVideoEmbedUrl, isDirectVideoFile } from "./shared";

export function VideoPreview({ url }: { url: string }) {
  const embedUrl = getVideoEmbedUrl(url);

  if (embedUrl) {
    return (
      <div className="aspect-video overflow-hidden rounded-lg bg-black">
        <iframe
          src={embedUrl}
          title="Lesson video"
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (isDirectVideoFile(url)) {
    return (
      <video src={url} controls className="aspect-video w-full rounded-lg bg-black" />
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-lg border bg-background-secondary p-4 text-sm font-medium hover:border-primary hover:text-primary transition-colors"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white">
        <Play className="h-4 w-4" />
      </span>
      <span className="flex-1 truncate">Watch video</span>
      <ExternalLink className="h-4 w-4" />
    </a>
  );
}
