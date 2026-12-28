import "server-only";
import { structureActivities, type ActivityInput } from "@/lib/logic/activityText";

export const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const RTL_LETTER = String.raw`[\p{Script=Arabic}\p{Script=Hebrew}]`;
const LTR_LETTER = String.raw`(?!${RTL_LETTER})\p{L}`;
/** From the first to the last letter of one direction, with what is in between and a number right after it. */
const stretch = (letter: string) =>
  new RegExp(String.raw`(${letter}(?:\P{L}*${letter})*(?:\P{L}*\p{Nd}%?)?\p{M}*)`, "u");
const RTL_STRETCH = stretch(RTL_LETTER);
const LTR_STRETCH = stretch(LTR_LETTER);
/** Odd, so that the rest runs in the direction of the paragraph. Real text of 2,000 letters stays far below it. */
const MAX_RUNS = 401;
const STARTS_RTL = new RegExp(String.raw`^\P{L}*${RTL_LETTER}`, "u");

/**
 * Word needs to be told which way each piece of text runs, or it reorders the words of an Arabic sentence.
 * The first letter decides the direction of the paragraph; stretches in the other direction get their own run.
 * Every run takes time and memory, so a text that changes direction at each letter does not get one for each.
 */
function pieces(text: string): { rtl: boolean; runs: { text: string; rtl: boolean }[] } {
  const rtl = STARTS_RTL.test(text);
  const parts = text.split(rtl ? LTR_STRETCH : RTL_STRETCH);
  const rest = parts.splice(MAX_RUNS - 1).join("");
  const runs = [...parts, rest]
    // Splitting on a group puts the matches at the odd places.
    .map((part, index) => ({ text: part, rtl: (index % 2 === 1) !== rtl }))
    .filter((run) => run.text !== "");
  return { rtl, runs };
}

/**
 * The same content and order as `activitiesToText()`, as a Word document with real headings and lists.
 * Plain text only: no links, images, fields or macros, and no name in the document properties.
 */
export async function activitiesToDocx(activities: readonly ActivityInput[]): Promise<Uint8Array<ArrayBuffer>> {
  // Large, and only this needs it.
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");

  const paragraph = (text: string, kind: { heading?: "Heading1" | "Heading2"; bullet?: { level: number } } = {}) => {
    const { rtl, runs } = pieces(text);
    return new Paragraph({
      ...kind,
      ...(rtl && { bidirectional: true }),
      children: runs.map((run) => new TextRun({ text: run.text, ...(run.rtl && { rightToLeft: true }) })),
    });
  };

  const children = structureActivities(activities).flatMap((section) => [
    paragraph(section.heading, { heading: HeadingLevel.HEADING_1 }),
    ...section.entries.flatMap((entry) => [
      paragraph(entry.line, { heading: HeadingLevel.HEADING_2 }),
      ...entry.bullets.map((point) => paragraph(point, { bullet: { level: 0 } })),
      ...(entry.description?.split("\n") ?? []).map((line) => paragraph(line)),
    ]),
  ]);

  const document = new Document({
    title: "Activities",
    // The library writes "Un-named" when these are left out, and nothing when they are empty.
    creator: "",
    lastModifiedBy: "",
    styles: {
      default: {
        document: {
          run: {
            font: { ascii: "Calibri", hAnsi: "Calibri", cs: "Arial" },
            size: 22,
            language: { value: "en-GB", bidirectional: "ar-AE" },
          },
        },
        heading1: {
          run: { size: 28, bold: true, color: "000000" },
          paragraph: { keepNext: true, spacing: { before: 320, after: 80 } },
        },
        heading2: {
          run: { size: 22, bold: true, color: "000000" },
          paragraph: { keepNext: true, spacing: { before: 160, after: 40 } },
        },
      },
    },
    sections: [{ children }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(document));
}
