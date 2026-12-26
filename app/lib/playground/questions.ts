// The questions offered beside the editor. Each one shows a different thing a
// document database does, in the order a newcomer would meet them.
export type Question = {
  id: string;
  label: string;
  query: string;
  /** One sentence on what to notice in the result */
  note: string;
};

export const questions: Question[] = [
  {
    id: "over-100k",
    label: "Which stores earn over $100,000?",
    query: 'db.stores.find({ "sales.revenue": { $gt: 100000 } })',
    note: "A filter is a document too. The dot in “sales.revenue” reaches into the nested sales object.",
  },
  {
    id: "top-five",
    label: "Which five earn the most?",
    query: 'db.stores\n  .find({}, { _id: 0, name: 1, "sales.revenue": 1 })\n  .sort({ "sales.revenue": -1 })\n  .limit(5)',
    note: "The second argument picks the fields to return. Sort and limit chain onto the result.",
  },
  {
    id: "smart-home",
    label: "Who sells smart-home products?",
    query: 'db.stores.find({\n  "sales.salesByCategory.categoryName": /^Smart/\n})',
    note: "Each store keeps its categories in a list. One path searches every entry, with no join.",
  },
  {
    id: "companies",
    label: "How do the companies compare?",
    query: 'db.stores.aggregate([\n  { $group: {\n      _id: "$company",\n      stores: { $sum: 1 },\n      revenue: { $sum: "$sales.revenue" }\n  } },\n  { $sort: { revenue: -1 } }\n])',
    note: "A pipeline passes documents from stage to stage. Here every store moves into a row for its company.",
  },
  {
    id: "your-store",
    label: "Add a store of your own",
    query: 'db.stores.insertOne({\n  name: "The Night Owl",\n  city: "Marvinfort",\n  open24Hours: true,\n  sales: { revenue: 180000 },\n  regulars: ["Ada", "Edgar"]\n})',
    note: "No other store has open24Hours or regulars. Documents in one collection can differ, so nothing needs migrating.",
  },
];

export const firstQuestion = questions[0];
