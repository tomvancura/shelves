// Puts files into a ZIP without compressing them, since photos already are.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function checksum(data: Uint8Array) {
  let c = 0xffffffff;
  for (const byte of data) c = TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
// Numbers as a ZIP writes them, lowest byte first. Each comes with its size in bytes.
function numbers(...list: [value: number, size: 2 | 4][]) {
  const view = new DataView(new ArrayBuffer(list.reduce((n, [, size]) => n + size, 0)));
  let at = 0;
  for (const [value, size] of list) {
    if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}

export interface Packed { name: string; data: Blob }
export async function zip(files: Packed[], now = new Date()) {
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  const parts: BlobPart[] = [], index: BlobPart[] = [];
  let at = 0, indexSize = 0;
  for (const { name, data } of files) {
    const called = new TextEncoder().encode(name), sum = checksum(new Uint8Array(await data.arrayBuffer()));
    // Version 2.0, a name in UTF-8, no compression.
    const about = numbers([20, 2], [0x800, 2], [0, 2], [time, 2], [date, 2], [sum, 4], [data.size, 4], [data.size, 4], [called.length, 2], [0, 2]);
    parts.push(numbers([0x04034b50, 4]), about, called, data);
    index.push(numbers([0x02014b50, 4], [20, 2]), about, numbers([0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), called);
    at += 30 + called.length + data.size;
    indexSize += 46 + called.length;
  }
  return new Blob([...parts, ...index, numbers([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [indexSize, 4], [at, 4], [0, 2])], { type: "application/zip" });
}
