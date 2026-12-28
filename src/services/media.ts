const pictures = /\.(jpe?g|jfif|png|gif|webp|bmp|tiff?|hei[cf]|avif|svg|ico)$/i;
const videos = /\.(mp4|m4v|mov|avi|mkv|webm|wmv|mpe?g)$/i;
const sounds = /\.(mp3|wav|m4a|aac|flac|ogg|opus|wma|aiff?)$/i;

export type MediaKind = "picture" | "video" | "sound" | "other";

export function mediaKind(path: string): MediaKind {
  if (pictures.test(path)) return "picture";
  if (videos.test(path)) return "video";
  return sounds.test(path) ? "sound" : "other";
}
