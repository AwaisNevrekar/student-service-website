import { inflateRawSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { activitiesToDocx } from "@/lib/export/docx";
import { activitiesToText, type ActivityInput } from "@/lib/logic/activityText";

/** Reads a zip file through its own index, with nothing but Node. */
function unzip(zip: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left -= 1) {
    expect(zip.readUInt32BE(at)).toBe(0x504b0102);
    const nameEnd = at + 46 + zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + zip.readUInt32LE(at + 20));
    const content = zip.readUInt16LE(at + 10) === 8 ? inflateRawSync(raw) : raw;
    expect(content.length).toBe(zip.readUInt32LE(at + 24));
    files.set(zip.toString("utf8", at + 46, nameEnd), content.toString("utf8"));
    at = nameEnd + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };

interface Line {
  text: string;
  style: string | undefined;
  list: boolean;
  xml: string;
}

function paragraphs(files: Map<string, string>): Line[] {
  const xml = files.get("word/document.xml") ?? "";
  return [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)].map(([, inner = ""]) => ({
    text: [...inner.matchAll(/<w:t[^>]*>(.*?)<\/w:t>/gs)]
      .map(([, text = ""]) => text.replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? entity))
      .join(""),
    style: /<w:pStyle w:val="([^"]+)"/.exec(inner)?.[1],
    list: inner.includes("<w:numPr>"),
    xml: inner,
  }));
}

const activities: ActivityInput[] = [
  {
    category: "club",
    title: "President",
    organisation: 'Chess & "Go" <Club>',
    startDate: "2025-09-01",
    impact: ["Led 12 people", "Raised 40% more 🚀"],
    description: "Not shown, because there are points.",
  },
  { category: "research", title: "مساعد باحث", organisation: "جامعة دبي", startDate: "2024-09-01", endDate: "2025-05-01", description: "First line\nقاد فريق Robotics Club في دبي" },
];

describe("activitiesToDocx", () => {
  let files: Map<string, string>;
  let lines: Line[];
  beforeAll(async () => {
    files = unzip(Buffer.from(await activitiesToDocx(activities)));
    lines = paragraphs(files);
  });

  it("is a Word package with every part it names", () => {
    const types = files.get("[Content_Types].xml") ?? "";
    expect(types).toContain("application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml");
    for (const [, part = ""] of types.matchAll(/PartName="\/([^"]+)"/g)) expect([...files.keys()]).toContain(part);
    expect(files.get("_rels/.rels")).toContain("word/document.xml");
    for (const [name, xml] of files) if (/\.(xml|rels)$/.test(name)) expect(xml, name).toMatch(/^<\?xml/);
  });

  it("has the same words in the same order as the text export", () => {
    const text = activitiesToText(activities)
      .split("\n")
      .filter(Boolean)
      .map((line) => line.replace(/^- /, ""));
    expect(lines.map((line) => line.text)).toEqual(text);
    expect(text).toContain('President, Chess & "Go" <Club> (Sep 2025 to Present)');
  });

  it("uses real headings and lists", () => {
    const kinds = lines.map(({ style, list }) => [style, list]);
    expect(kinds).toEqual([
      ["Heading1", false],
      ["Heading2", false],
      ["ListParagraph", true],
      ["ListParagraph", true],
      ["Heading1", false],
      ["Heading2", false],
      [undefined, false],
      [undefined, false],
    ]);
    const styles = files.get("word/styles.xml") ?? "";
    expect(styles).toMatch(/w:styleId="Heading1"/);
    expect(styles).toMatch(/w:styleId="Heading2"/);
    expect(files.get("word/numbering.xml")).toContain('<w:numFmt w:val="bullet"/>');
  });

  it("marks right-to-left text piece by piece", () => {
    const runsOf = (line?: Line) =>
      [...(line?.xml ?? "").matchAll(/<w:r>(.*?)<\/w:r>/gs)].map(([, run = ""]) => [
        /<w:t[^>]*>(.*?)<\/w:t>/s.exec(run)?.[1],
        run.includes("<w:rtl/>"),
      ]);
    expect(lines.at(-1)?.xml).toContain("<w:bidi/>");
    expect(runsOf(lines.at(-1))).toEqual([
      ["قاد فريق ", true],
      ["Robotics Club", false],
      [" في دبي", true],
    ]);
    // The year stays with its month.
    expect(runsOf(lines[5])).toEqual([
      ["مساعد باحث, جامعة دبي (", true],
      ["Sep 2024 to May 2025", false],
      [")", true],
    ]);
    expect(lines[1]?.xml).not.toMatch(/w:bidi|w:rtl/);
  });

  it("keeps every letter of a text that changes direction all the time, without a piece for each", async () => {
    const mixed = async (description: string) => {
      const file = await activitiesToDocx([{ category: "other", title: "T", description }]);
      const line = paragraphs(unzip(Buffer.from(file))).at(-1);
      return { text: line?.text, runs: line?.xml.match(/<w:r>/g)?.length ?? 0, last: line?.xml.split("<w:r>").at(-1) ?? "" };
    };
    for (const [text, rtl] of [["a\u0628".repeat(1000), false], ["\u0628a".repeat(1000), true]] as const) {
      const { runs, last, ...line } = await mixed(text);
      expect(line.text).toBe(text);
      expect(runs).toBe(401);
      // What is left runs in the direction of the paragraph.
      expect(last.includes("<w:rtl/>")).toBe(rtl);
    }
    // A word list in two languages is not cut short: 380 pieces.
    const list = "pen \u0642\u0644\u0645 ".repeat(190).trim();
    expect(await mixed(list)).toMatchObject({ text: list, runs: 380 });
  });

  it("loads nothing from elsewhere, runs nothing and names nobody", () => {
    for (const [name, xml] of files) {
      expect(name).not.toMatch(/vba|macro|embeddings|media/i);
      expect(xml, name).not.toMatch(/TargetMode="External"|macroEnabled|<w:instrText|<w:altChunk|attachedTemplate/);
    }
    const core = files.get("docProps/core.xml") ?? "";
    expect(core).toContain("<dc:title>Activities</dc:title>");
    expect(core).not.toMatch(/dc:creator|lastModifiedBy|Un-named|dc:description|cp:keywords/);
    const custom = files.get("docProps/custom.xml") ?? "";
    expect(custom).not.toContain("<property");
    for (const part of ["docProps/core.xml", "docProps/app.xml", "word/comments.xml", "word/footnotes.xml"]) {
      expect(files.get(part) ?? "", part).not.toMatch(/President|Chess|باحث/);
    }
  });

  it("survives characters that XML does not allow", async () => {
    const odd = await activitiesToDocx([{ category: "other", title: "A\u0001B\uFFFEC\uD800D", impact: ["]]> &amp; {x}"] }]);
    const [, title, point] = paragraphs(unzip(Buffer.from(odd)));
    expect(title?.text).toBe("A BC\uFFFDD");
    expect(point?.text).toBe("]]> &amp; {x}");
  });
});
