// Cutting pictures out of the photo.
import { hasPlace } from "./books.ts";
import { revive, TURNS, type Draft, type Kept } from "./review.ts";
import { rectangle } from "./shape.ts";
import type { Direction, Place } from "./types.ts";

export interface Frame { l: number; t: number; r: number; b: number }

export const toJpeg = (c: HTMLCanvasElement, quality = .9) => new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("The picture couldn’t be prepared.")), "image/jpeg", quality));

// A small copy of a row's photo, to show while the full one loads. It is about a tenth of the size.
export async function shrink(photo: Blob) {
  const image = await createImageBitmap(photo), c = document.createElement("canvas"), k = Math.min(1, 960 / image.width);
  c.width = Math.round(image.width * k);
  c.height = Math.round(image.height * k);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(image, 0, 0, c.width, c.height);
  image.close();
  return toJpeg(c, .6);
}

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

// Opens a review that was left, with its pictures made again.
export async function reopen(kept: Kept): Promise<Draft> {
  const [photo, row] = await Promise.all([createImageBitmap(kept.file), drawn(kept.blob)]);
  return revive({ ...kept, photo, row });
}
export async function drawn(picture: Blob) {
  const image = await createImageBitmap(picture), row = document.createElement("canvas");
  row.width = image.width;
  row.height = image.height;
  row.getContext("2d")!.drawImage(image, 0, 0);
  return row;
}

// Draws one book, turned so that its lettering is level. With "around", its neighbours show dimmed beside it.
export function drawBook(canvas: HTMLCanvasElement, { photo, frame }: Pick<Draft, "photo" | "frame">, book: Partial<Place> & { dir: Direction }, around: boolean) {
  const placed = hasPlace(book), { cx, cy, w, h, lean } = rectangle(placed ? book : { x0: 0, x1: 1 }, frame.w, frame.h);
  const pad = placed && around ? Math.min(w, h) * .3 : 0;
  // What to show, measured from the middle of the book along its own edges. It stops at the frame, unless the book leans: then the corners are left dark.
  let left = -w / 2 - pad, top = -h / 2 - pad, right = w / 2 + pad, bottom = h / 2 + pad;
  if (!lean) [left, top, right, bottom] = [Math.max(-cx, left), Math.max(-cy, top), Math.min(frame.w - cx, right), Math.min(frame.h - cy, bottom)];
  const W = right - left, H = bottom - top;
  const k = Math.min(1, 1800 / Math.max(W, H)), t = placed ? TURNS[book.dir] : 0;
  canvas.width = Math.max(1, (t % 2 ? H : W) * k);
  canvas.height = Math.max(1, (t % 2 ? W : H) * k);
  const g = canvas.getContext("2d")!;
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate(t * Math.PI / 2);
  g.scale(k, k);
  g.translate(-(left + right) / 2, -(top + bottom) / 2);
  if (lean) {
    g.save();
    g.rotate(-lean);
    g.drawImage(photo, frame.x, frame.y, frame.w, frame.h, -cx, -cy, frame.w, frame.h);
    g.restore();
  } else g.drawImage(photo, frame.x + cx + left, frame.y + cy + top, W, H, left, top, W, H);
  if (!pad) return;
  g.fillStyle = "#000a";
  g.beginPath();
  g.rect(left, top, W, H);
  g.rect(-w / 2, -h / 2, w, h);
  g.fill("evenodd");
  g.strokeStyle = "#ffd45e";
  g.lineWidth = Math.max(2, canvas.width / 320) / k;
  g.strokeRect(-w / 2, -h / 2, w, h);
}
