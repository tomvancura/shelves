// Reads the barcode on a book's back cover from the camera's picture, on the phone itself. Safari has no reader of its own.
// Loaded only when a barcode is scanned, as the reader is large.
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import reader from "zxing-wasm/reader/zxing_reader.wasm?url";
import { isbnIn } from "./lookup.ts";

export const ready = async () => { await prepareZXingModule({ overrides: { locateFile: () => reader }, fireImmediately: true }); };

const LARGEST = 1280; // pixels along the longer side: enough for the thinnest bars, and quick to go through
const canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { willReadFrequently: true })!;
// The ISBN that the camera sees now, if any.
export async function readIsbn(video: HTMLVideoElement) {
  const { videoWidth: w, videoHeight: h } = video, scale = Math.min(1, LARGEST / Math.max(w, h));
  if (!w || !h) return null;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  pen.drawImage(video, 0, 0, canvas.width, canvas.height);
  const found = await readBarcodes(pen.getImageData(0, 0, canvas.width, canvas.height), { formats: ["EAN13"], maxNumberOfSymbols: 4 });
  for (const { text } of found) {
    const isbn = isbnIn(text);
    if (isbn) return isbn;
  }
  return null;
}
