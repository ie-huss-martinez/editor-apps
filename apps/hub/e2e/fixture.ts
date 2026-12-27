import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";

/**
 * PDFs written here, so the repository holds no binary fixture and the
 * tests need no PDF library. Each page has its own size, so a test can tell
 * which pages a tool kept. The cross-reference offsets are computed, so the
 * files are valid as they stand.
 */

/** A page's width and height, in points. */
export type PageBox = readonly [width: number, height: number];

/** A PDF with one page per box, and any further objects and trailer entries. */
export function pdfWith(
  boxes: readonly PageBox[],
  extraObjects: readonly string[] = [],
  trailerExtra = "",
): Buffer {
  const kids = boxes.map((_, index) => `${index + 3} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${boxes.length} >>`,
    ...boxes.map(
      ([width, height]) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] >>`,
    ),
    ...extraObjects,
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${trailerExtra} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

/** Three pages: 101 × 111, 202 × 222 and 303 × 333. */
export const THREE_PAGES = pdfWith([
  [101, 111],
  [202, 222],
  [303, 333],
]);

/** Two pages: 404 × 444 and 505 × 555. */
export const TWO_PAGES = pdfWith([
  [404, 444],
  [505, 555],
]);

/** The padding the PDF standard gives a password shorter than 32 bytes. */
const PADDING = Buffer.from(
  "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a",
  "hex",
);

/** RC4, which the standard's oldest encryption uses, and Node no longer offers. */
function rc4(key: Buffer, data: Buffer): Buffer {
  const state = Array.from({ length: 256 }, (_, index) => index);
  const at = (index: number) => state[index] as number;
  let j = 0;
  for (let i = 0; i < 256; i += 1) {
    j = (j + at(i) + (key[i % key.length] as number)) & 0xff;
    [state[i], state[j]] = [at(j), at(i)];
  }
  const output = Buffer.alloc(data.length);
  let i = 0;
  j = 0;
  for (let index = 0; index < data.length; index += 1) {
    i = (i + 1) & 0xff;
    j = (j + at(i)) & 0xff;
    [state[i], state[j]] = [at(j), at(i)];
    output[index] = (data[index] as number) ^ at((at(i) + at(j)) & 0xff);
  }
  return output;
}

const md5 = (...parts: Buffer[]) => createHash("md5").update(Buffer.concat(parts)).digest();
const padded = (password: string) =>
  Buffer.concat([Buffer.from(password, "latin1"), PADDING]).subarray(0, 32);

/**
 * One page that needs a password to open: the standard's first security
 * handler (40-bit RC4, revision 2), which every reader still opens.
 */
export function lockedPdf(password: string): Buffer {
  const id = Buffer.from("00112233445566778899aabbccddeeff", "hex");
  const owner = rc4(md5(padded(password)).subarray(0, 5), padded(password));
  const key = md5(padded(password), owner, Buffer.from([0xfc, 0xff, 0xff, 0xff]), id).subarray(
    0,
    5,
  );
  const user = rc4(key, PADDING);
  const hex = (bytes: Buffer) => `<${bytes.toString("hex")}>`;
  return pdfWith(
    [[300, 400]],
    [`<< /Filter /Standard /V 1 /R 2 /O ${hex(owner)} /U ${hex(user)} /P -4 >>`],
    ` /Encrypt 4 0 R /ID [${hex(id)} ${hex(id)}]`,
  );
}

/** What a PDF a tool made holds, read from its objects, with compressed streams inflated. */
export interface PdfContents {
  /** The file's first bytes, `%PDF-` for a PDF. */
  readonly header: string;
  readonly pages: number;
  /** Each page's size, as `widthxheight`, sorted. */
  readonly boxes: string[];
  /** Each `/Rotate` value, sorted. */
  readonly rotations: number[];
}

/**
 * Reads what a tool made, well enough to check its pages, without a PDF
 * library: qpdf may put objects in compressed object streams, so every
 * stream that inflates is read too.
 */
export function inspectPdf(bytes: Buffer): PdfContents {
  let text = bytes.toString("latin1");
  for (const match of text.matchAll(/stream\r?\n/g)) {
    const start = match.index + match[0].length;
    const end = text.indexOf("endstream", start);
    try {
      text += `\n${inflateSync(bytes.subarray(start, end)).toString("latin1")}`;
    } catch {
      // Not a Flate stream.
    }
  }
  return {
    header: bytes.subarray(0, 5).toString("latin1"),
    pages: [...text.matchAll(/\/Type\s*\/Page(?![a-zA-Z])/g)].length,
    boxes: [...text.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+(\d+)\s+(\d+)\s*\]/g)]
      .map((match) => `${match[1]}x${match[2]}`)
      .sort(),
    rotations: [...text.matchAll(/\/Rotate\s+(-?\d+)/g)]
      .map((match) => Number(match[1]))
      .sort((a, b) => a - b),
  };
}
