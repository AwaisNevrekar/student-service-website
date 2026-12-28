import { Fragment } from "react";

const SIGNS: Record<string, string> = { "×": "times", "÷": "divided by", "−": "minus", "=": "equals" };

/** One line of a sum. The signs are read out as words (docs/ux/COPY.md section 7). */
export function Formula({ children }: { children: string }) {
  return children.split(/([×÷−=])/).map((piece, i) => {
    const word = SIGNS[piece];
    return word ? (
      <Fragment key={i}>
        <span aria-hidden="true">{piece}</span>
        <span className="sr-only">{word}</span>
      </Fragment>
    ) : (
      piece
    );
  });
}
