import * as accumulators from "mingo/operators/accumulator";
import * as expressions from "mingo/operators/expression";
import * as stages from "mingo/operators/pipeline";
import * as projections from "mingo/operators/projection";
import * as conditions from "mingo/operators/query";
import * as updates from "mingo/operators/update";
import * as windows from "mingo/operators/window";
import { closestTo } from "../closest";

// Tells a mistyped operator from one that exists but does not run in the browser

/** Names that the engine in the browser does not know, although the reference or a server does */
const ELSEWHERE = [
  "$accumulator", "$binarySize", "$box", "$bsonSize", "$center", "$centerSphere", "$changeStream", "$collStats",
  "$comment", "$currentOp", "$each", "$function", "$geoIntersects", "$geometry", "$geoNear", "$geoWithin",
  "$indexStats", "$inverseMatch", "$maxDistance", "$meta", "$minDistance", "$natural", "$near", "$nearSphere",
  "$polygon", "$position", "$search", "$setOnInsert", "$shift", "$text", "$toObjectId", "$tsIncrement", "$tsSecond",
  "$vectorSearch", "$where",
];

const NAMES = new Set([
  ...[stages, conditions, updates, expressions, accumulators, projections, windows].flatMap((operators) => Object.keys(operators)),
  ...ELSEWHERE,
].filter((name) => name.startsWith("$")));

/** What to say about an operator that did not run, or null when it exists */
export function mistyped(name: string): string | null {
  if (NAMES.has(name)) return null;
  const meant = closestTo(name, NAMES);
  return meant ? `There is no operator ${name}. Did you mean ${meant}?` : `There is no operator ${name}. Check its name in the reference.`;
}
