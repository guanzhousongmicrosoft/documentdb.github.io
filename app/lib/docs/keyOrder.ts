import type { Call, Doc } from "../playground/parse";

// The engine in the browser puts the fields of its answers in another order than
// the server: _id last, and the rest as a projection lists them.

const isDropped = (value: unknown) => value === 0 || value === false;
const top = (path: string) => path.split(".")[0];

/** The fields that a projection leaves: those that were there in their old order, also when it computes them again, then new ones */
function projected(order: string[], projection: Doc): string[] {
  const entries = Object.entries(projection);
  const rest = entries.filter(([name]) => name !== "_id");
  if (rest.length > 0 && rest.every(([, value]) => isDropped(value))) return order;
  const names = rest.map(([path]) => top(path));
  return ["_id", ...order.filter((name) => names.includes(name)), ...names.filter((name) => !order.includes(name))];
}

/** The order after all stages of a pipeline. Null when it is up to the documents themselves. */
function afterStages(order: string[] | null, stages: Doc[]): string[] | null {
  return stages.reduce<string[] | null>((before, stage) => {
    const [name, spec] = Object.entries(stage)[0] ?? [];
    if (name === "$group" || name === "$setWindowFields" || name === "$bucket") {
      const fields = Object.keys((name === "$group" ? spec : (spec as Doc).output ?? {}) as Doc);
      return name === "$setWindowFields" ? before && [...before, ...fields] : ["_id", ...fields];
    }
    if (name === "$replaceRoot" || name === "$replaceWith" || name === "$facet") return null;
    if (!before) return null;
    if (name === "$project") return projected(before, spec as Doc);
    if (name === "$addFields" || name === "$set") return [...before, ...Object.keys(spec as Doc).map(top)];
    if (name === "$lookup" || name === "$graphLookup") return [...before, String((spec as Doc).as)];
    return before;
  }, order);
}

/** Puts the fields of an answer in the order of the server. `stored` are the documents it was made from. */
export function inServerOrder(documents: Doc[], [first, ...rest]: Call[], stored: Doc[]): Doc[] {
  const byId = new Map(stored.map((document) => [document._id, document]));
  return documents.map((document) => {
    const source = byId.get(document._id) ?? stored[0];
    const before = source ? Object.keys(source) : null;
    let order = before;
    if (first.name === "aggregate") order = afterStages(before, first.args.flat() as Doc[]);
    else if (first.name.startsWith("find")) {
      const projection = first.args[1] ?? rest.find(({ name }) => name === "projection")?.args[0];
      if (before && projection && first.name !== "findAndModify" && !/^findOneAnd/.test(first.name)) order = projected(before, projection as Doc);
    }
    if (!order) return document;
    const place = (name: string) => {
      const at = order.indexOf(name);
      return at < 0 ? order.length : at;
    };
    return Object.fromEntries(Object.entries(document).sort(([a], [b]) => place(a) - place(b)));
  });
}
