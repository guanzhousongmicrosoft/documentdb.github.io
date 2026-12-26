import { Fragment } from "react";

/** Where the parts of a long name meet: after a dot, slash, underscore and the like, and before a capital */
const JOINTS = /(?<=\w[._/=(@:,]+)(?=[\w$'"<-])|(?<=[a-z\d])(?=[A-Z][a-z])/;

const LONGEST_WHOLE_WORD = 20;

export const partsOf = (word: string) => (word.length > LONGEST_WHOLE_WORD ? word.split(JOINTS) : [word]);

/**
 * Offers line breaks where the parts of a long name meet, so that it is not cut at
 * a random letter. Browsers also break after a hyphen, which would leave "--" alone.
 */
export default function Breakable({ children }: { children: string }) {
  return children.split(/(\s+)/).map((word, index) =>
    partsOf(word).map((part, position) => {
      const flag = position ? undefined : /^-+[^-]+/.exec(part)?.[0];
      return (
        <Fragment key={`${index}-${position}`}>
          {position ? <wbr /> : null}
          {flag ? <><span className="whitespace-nowrap">{flag}</span>{part.slice(flag.length)}</> : part}
        </Fragment>
      );
    }));
}
