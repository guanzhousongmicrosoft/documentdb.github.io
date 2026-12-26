import { ObjectId, Timestamp, type Doc } from "./parse";

/** Turns the extended JSON of the sample file into the values a driver returns */
export function revive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(revive);
  if (value === null || typeof value !== "object") return value;
  // Results that come from the engine already hold real values
  if (value instanceof Date || value instanceof RegExp || value instanceof ObjectId || value instanceof Timestamp) return value;
  const object = value as Doc;
  if ("$date" in object) return new Date(object.$date as string);
  if ("$timestamp" in object) {
    const { t, i } = object.$timestamp as { t: number; i: number };
    return new Timestamp(t, i);
  }
  if ("$numberLong" in object) return Number(object.$numberLong);
  return Object.fromEntries(Object.entries(object).map(([key, entry]) => [key, revive(entry)]));
}
