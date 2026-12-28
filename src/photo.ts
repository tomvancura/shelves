// Cutting pictures out of the photo.
import { hasPlace } from "./books.ts";
import { TURNS, type Draft } from "./review.ts";
import type { Direction, Place } from "./types.ts";

export interface Frame { l: number; t: number; r: number; b: number }

export const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("The picture couldn’t be prepared.")), "image/jpeg", .9));

// The framed row, no larger than Claude's image limit, so the pixel positions it gives match ours.
export function cropRow(photo: ImageBitmap, box: Frame) {
  const frame = { x: box.l * photo.width, y: box.t * photo.height, w: (box.r - box.l) * photo.width, h: (box.b - box.t) * photo.height };
  const { x, y, w, h } = frame, row = document.createElement("canvas");
  let k = Math.min(1, 2400 / Math.max(w, h));
  while (Math.ceil(w * k / 28) * Math.ceil(h * k / 28) > 4700) k *= .97;
  row.width = Math.round(w * k);
  row.height = Math.round(h * k);
  row.getContext("2d")!.drawImage(photo, x, y, w, h, 0, 0, row.width, row.height);
  return { row, frame };
}

// Draws one book, turned so that its lettering is level. With "around", its neighbours show dimmed beside it.
export function drawBook(canvas: HTMLCanvasElement, { photo, frame }: Pick<Draft, "photo" | "frame">, book: Partial<Place> & { dir: Direction }, around: boolean) {
  const placed = hasPlace(book), { x0, x1, y0, y1 } = placed ? book as Place : { x0: 0, x1: 1, y0: 0, y1: 1 };
  const x = x0 * frame.w, y = y0 * frame.h, w = (x1 - x0) * frame.w, h = (y1 - y0) * frame.h;
  const pad = placed && around ? Math.min(w, h) * .3 : 0;
  const left = Math.max(0, x - pad), top = Math.max(0, y - pad);
  const W = Math.min(frame.w, x + w + pad) - left, H = Math.min(frame.h, y + h + pad) - top;
  const k = Math.min(1, 1800 / Math.max(W, H)), t = placed ? TURNS[book.dir] : 0;
  canvas.width = Math.max(1, (t % 2 ? H : W) * k);
  canvas.height = Math.max(1, (t % 2 ? W : H) * k);
  const g = canvas.getContext("2d")!;
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate(t * Math.PI / 2);
  g.scale(k, k);
  g.translate(-W / 2, -H / 2);
  g.drawImage(photo, frame.x + left, frame.y + top, W, H, 0, 0, W, H);
  if (!pad) return;
  g.fillStyle = "#000a";
  g.beginPath();
  g.rect(0, 0, W, H);
  g.rect(x - left, y - top, w, h);
  g.fill("evenodd");
  g.strokeStyle = "#ffd45e";
  g.lineWidth = Math.max(2, canvas.width / 320) / k;
  g.strokeRect(x - left, y - top, w, h);
}
