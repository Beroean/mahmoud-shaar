/**
 * Just enough of an .xlsx reader for the Syria build: every worksheet's cells as text, row by row.
 * No formulas, dates or styles: the files it reads (Transparency International's CPI results) are
 * plain tables of text and numbers.
 */
import yauzl from "yauzl";

/** The files in a zip, by name, as text. */
function unzip(buf: Buffer): Promise<Map<string, string>> {
  return new Promise((ok, fail) => {
    yauzl.fromBuffer(buf, { lazyEntries: true }, (e, zip) => {
      if (e || !zip) return fail(e ?? new Error("not a zip file"));
      const out = new Map<string, string>();
      zip.on("error", fail);
      zip.on("end", () => ok(out));
      zip.on("entry", (entry: yauzl.Entry) => {
        if (entry.fileName.endsWith("/")) return zip.readEntry();
        zip.openReadStream(entry, (err, stream) => {
          if (err || !stream) return fail(err ?? new Error(`cannot read ${entry.fileName}`));
          const chunks: Buffer[] = [];
          stream.on("data", (c: Buffer) => chunks.push(c));
          stream.on("error", fail);
          stream.on("end", () => {
            out.set(entry.fileName, Buffer.concat(chunks).toString("utf8"));
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const unescapeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m),
  );

/** The text of an element's <t> runs, joined (rich text splits one string into several runs). */
const runs = (xml: string) => unescapeXml([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

/** "AB" → 27: the column letters of a cell reference, as a 0-based index. */
export const column = (letters: string) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** One worksheet's rows, each as an array of cell texts by column ("" for an empty cell). */
export function parseSheet(xml: string, shared: string[]): string[][] {
  const rows: string[][] = [];
  for (const [, row] of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const [, ref, attrs, inner = ""] of row.matchAll(/<c\b[^>]*?\br="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const type = /\bt="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? "";
      const text = type === "s" ? (shared[Number(v)] ?? "") : type === "inlineStr" ? runs(inner) : unescapeXml(v);
      cells[column(ref)] = text;
    }
    rows.push(Array.from(cells, (c) => c ?? ""));
  }
  return rows;
}

/** Every worksheet in an .xlsx file, in the order they are stored. */
export async function readXlsx(buf: Buffer): Promise<string[][][]> {
  const files = await unzip(buf);
  const sharedXml = files.get("xl/sharedStrings.xml") ?? "";
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]));
  return [...files.keys()]
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => Number(/\d+/.exec(a.slice(14))![0]) - Number(/\d+/.exec(b.slice(14))![0]))
    .map((n) => parseSheet(files.get(n)!, shared));
}
