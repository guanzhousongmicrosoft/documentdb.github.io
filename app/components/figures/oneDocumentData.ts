/** One store from public/data/stores-sample.json, with a shortened id and without its dates and coordinates */
const store = {
  _id: "2a36cd04…",
  name: "Relecloud | Art Supply Market - Port Drew",
  staff: { employeeCount: { fullTime: 10, partTime: 15 } },
  sales: {
    salesByCategory: [
      { categoryName: "Sketchbooks", totalSales: 31970 },
      { categoryName: "Brushes", totalSales: 45472 },
    ],
    revenue: 77442,
  },
  promotionEvents: [
    {
      eventName: "Fantastic Savings Fiesta",
      discounts: [
        { categoryName: "Brushes", discountPercentage: 8 },
        { categoryName: "Sketchbooks", discountPercentage: 23 },
      ],
    },
  ],
  company: "Relecloud",
  city: "Port Drew",
};

type Value = string | number | Value[] | { [key: string]: Value };

/**
 * A value in the document. `place` names this one value (list positions
 * included), `path` is what a query calls it.
 */
export type Field = { place: string; path: string; quoted: boolean; parts: string[] };

export type Token =
  | { type: "mark"; text: string }
  | { type: "key"; name: string; path: string; place: string }
  | { type: "field"; field: Field };

/** The groups of a line stay whole; a narrow screen may break the line between them */
export type Line = { depth: number; groups: Token[][] };

const WIDTH = 64;
const HARD_SPACE = "\u00a0";

const mark = (text: string): Token => ({ type: "mark", text });

const pathOf = (place: string) => place.split(".").filter((step) => !/^\d+$/.test(step)).join(".");

// The store name is long enough to need a break on phones, always at the same point
const partsOf = (value: string | number) => String(value).split(/ (?=- )/);

const childrenOf = (value: Value, place: string) =>
  Object.entries(value).map(([name, child]: [string, Value]) => {
    const childPlace = place ? `${place}.${name}` : name;
    const label: Token[] = Array.isArray(value)
      ? []
      : [{ type: "key", name, path: pathOf(childPlace), place: childPlace }, mark(`:${HARD_SPACE}`)];
    return { child, childPlace, label };
  });

function flat(value: Value, place: string): Token[][] {
  if (typeof value !== "object") {
    return [[{ type: "field", field: { place, path: pathOf(place), quoted: typeof value === "string", parts: partsOf(value) } }]];
  }
  const [open, close] = Array.isArray(value) ? "[]" : "{}";
  const entries = childrenOf(value, place);
  return entries.flatMap(({ child, childPlace, label }, index) => {
    const groups = flat(child, childPlace);
    groups[0].unshift(...(index === 0 ? [mark(open + HARD_SPACE)] : []), ...label);
    groups[groups.length - 1].push(mark(index < entries.length - 1 ? "," : HARD_SPACE + close));
    return groups;
  });
}

function lengthOf(groups: Token[][]) {
  return groups.flat().reduce((sum, token) => {
    if (token.type === "mark") return sum + token.text.length;
    if (token.type === "key") return sum + token.name.length;
    return sum + token.field.parts.join(" ").length + (token.field.quoted ? 2 : 0);
  }, groups.length - 1);
}

/** The shell's layout: a nested value goes on one line when it fits */
function print(value: Value, place = "", label: Token[] = [], tail = "", depth = 0): Line[] {
  const groups = flat(value, place);
  if (typeof value !== "object" || lengthOf(groups) + depth * 2 <= WIDTH) {
    groups[0].unshift(...label);
    groups[groups.length - 1].push(mark(tail));
    return [{ depth, groups }];
  }
  const [open, close] = Array.isArray(value) ? "[]" : "{}";
  const entries = childrenOf(value, place);
  return [
    { depth, groups: [[...label, mark(open)]] },
    ...entries.flatMap((entry, index) =>
      print(entry.child, entry.childPlace, entry.label, index < entries.length - 1 ? "," : "", depth + 1)),
    { depth, groups: [[mark(close + tail)]] },
  ];
}

export const lines = print(store);

export const fields = lines
  .flatMap((line) => line.groups.flat())
  .flatMap((token) => (token.type === "field" ? [token.field] : []));

const fieldAt = new Map(fields.map((field) => [field.place, field]));

/** Matches a value in the tables with the same value in the document */
export const pieceOf = (place: string, part: number) => `${place}/${part}`;

/** A cell holds a value of the document, or a key that only the tables need */
export type Cell = { field: Field } | { key: string; pointsTo?: string };
export type Column = { name: string; numeric?: boolean };
export type TableData = { name: string; columns: Column[]; rows: Cell[][] };

const at = (place: string): Cell => {
  const field = fieldAt.get(place);
  if (!field) throw new Error(`No value at ${place}`);
  return { field };
};
const storeKey: Cell = { key: store._id, pointsTo: "stores" };
const promotionKey = "1";

export const tables: TableData[] = [
  {
    name: "stores",
    columns: [{ name: "id" }, { name: "name" }, { name: "city" }, { name: "company" }, { name: "revenue", numeric: true }],
    rows: [[at("_id"), at("name"), at("city"), at("company"), at("sales.revenue")]],
  },
  {
    name: "staff",
    columns: [{ name: "store_id" }, { name: "full_time", numeric: true }, { name: "part_time", numeric: true }],
    rows: [[storeKey, at("staff.employeeCount.fullTime"), at("staff.employeeCount.partTime")]],
  },
  {
    name: "sales_by_category",
    columns: [{ name: "store_id" }, { name: "category" }, { name: "total_sales", numeric: true }],
    rows: store.sales.salesByCategory.map((_, index) => [
      storeKey,
      at(`sales.salesByCategory.${index}.categoryName`),
      at(`sales.salesByCategory.${index}.totalSales`),
    ]),
  },
  {
    name: "promotions",
    columns: [{ name: "id" }, { name: "event_name" }, { name: "store_id" }],
    rows: [[{ key: promotionKey }, at("promotionEvents.0.eventName"), storeKey]],
  },
  {
    name: "promotion_discounts",
    columns: [{ name: "promotion_id" }, { name: "category" }, { name: "percent", numeric: true }],
    rows: store.promotionEvents[0].discounts.map((_, index) => [
      { key: promotionKey, pointsTo: "promotions" },
      at(`promotionEvents.0.discounts.${index}.categoryName`),
      at(`promotionEvents.0.discounts.${index}.discountPercentage`),
    ]),
  },
];
