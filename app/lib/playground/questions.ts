// The questions offered around the editor. Each one shows a different thing a
// document database does, in the order a newcomer would meet them. On a wide
// screen the page keeps room for four lines of code, so none has more.
export type Question = {
  id: string;
  label: string;
  query: string;
  /** The same query with lines that fit a phone, where long ones would break in odd places */
  narrow?: string;
  /** One sentence on what to notice in the query */
  note: string;
  /** One small change to try */
  hint: string;
};

export const questions: Question[] = [
  {
    id: "over-100k",
    label: "Which stores earn over $100,000?",
    query: 'db.stores.find({\n  "sales.revenue": { $gt: 100000 }\n})',
    note: "A filter is a document too. The dot in “sales.revenue” reaches into the nested sales object.",
    hint: "Try another amount: change 100000 and press Run.",
  },
  {
    id: "top-five",
    label: "Which five stores earn the most?",
    query: 'db.stores.find({}, { _id: 0, name: 1, "sales.revenue": 1 })\n  .sort({ "sales.revenue": -1 })\n  .limit(5)',
    narrow: 'db.stores.find({}, {\n  _id: 0, name: 1,\n  "sales.revenue": 1\n})\n  .sort({ "sales.revenue": -1 })\n  .limit(5)',
    note: "The second argument picks the fields to return. Sort and limit chain onto the result.",
    hint: "Try a longer list: change limit(5) to limit(50).",
  },
  {
    id: "flash-sale",
    label: "Which stores ran a flash sale?",
    query: 'db.stores.find({\n  "promotionEvents.eventName": /^Flash/\n})',
    narrow: 'db.stores.find({\n  "promotionEvents.eventName":\n    /^Flash/\n})',
    note: "Each store keeps its sales events in a list. One path searches every entry, with no join.",
    hint: "Try another word: change /^Flash/ to /^Crazy/ or /Carnival/.",
  },
  {
    id: "companies",
    label: "Which eight companies earn the most?",
    query: 'db.stores.aggregate([\n  { $group: { _id: "$company", revenue: { $sum: "$sales.revenue" } } },\n  { $sort: { revenue: -1 } }, { $limit: 8 }\n])',
    narrow: 'db.stores.aggregate([\n  { $group: { _id: "$company",\n      revenue: {\n        $sum: "$sales.revenue" } } },\n  { $sort: { revenue: -1 } },\n  { $limit: 8 }\n])',
    note: "A pipeline passes documents from stage to stage. Here the stores move into a row for their company.",
    hint: "Try the averages: change $sum to $avg.",
  },
  {
    id: "your-store",
    label: "Add a store of your own",
    query: 'db.stores.insertOne({\n  name: "The Night Owl", city: "Marvinfort", open24Hours: true,\n  sales: { revenue: 180000 }, regulars: ["Ada", "Edgar"]\n})',
    narrow: 'db.stores.insertOne({\n  name: "The Night Owl",\n  city: "Marvinfort",\n  open24Hours: true,\n  sales: { revenue: 180000 },\n  regulars: ["Ada", "Edgar"]\n})',
    note: "No other store has open24Hours or regulars. Documents in one collection can differ, so nothing needs migrating.",
    hint: "Put in a shop you know and press Run. It stays in this page.",
  },
];

export const firstQuestion = questions[0];

/** The question that a text in the editor belongs to */
export const questionOf = (text: string) => questions.find(({ query, narrow }) => query === text || narrow === text);
