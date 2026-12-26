import { exampleOf } from "../lib/docs/examples";
import { highlightBlock, nameOf, wraps } from "../lib/docs/examplesHighlight";
import Example from "./docs/Example";

type CodeProps = {
  code: string;
  language?: string;
  /** The Markdown file the code comes from. Examples there may use documents that the same page adds. */
  page?: string;
};

/** Lines up to this length fit on a phone, so the block does not scroll and needs no stop for the keyboard */
const SHORT_LINE = 34;

export default function Code({ code, language = "javascript", page }: CodeProps) {
  const wrapped = wraps(code, language);
  return (
    <Example
      html={highlightBlock(code, language)}
      name={nameOf(code, language)}
      wrapped={wrapped}
      scrolls={!wrapped && code.split("\n").some((line) => line.length > SHORT_LINE)}
      setup={exampleOf(code, language, page)?.setup}
    />
  );
}
