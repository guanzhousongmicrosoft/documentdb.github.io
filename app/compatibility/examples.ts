import type { Example } from "../components/compatibility/SupportFinder";

/** A name that works, one that does not, and a pipeline in which one part is not supported */
export const examples: Example[] = [
  { label: "$lookup", text: "$lookup" },
  { label: "capped", text: "capped" },
  {
    label: "a pipeline",
    text: `db.orders.aggregate([
  { $match: { status: "paid", total: { $gte: 50 } } },
  { $lookup: { from: "shops", localField: "shop", foreignField: "_id", as: "shop" } },
  { $set: { typical: { $median: { input: "$items.price", method: "approximate" } } } },
  { $group: { _id: "$shop.city", sales: { $sum: "$total" } } },
  { $sort: { sales: -1 } },
  { $limit: 10 },
])`,
  },
];
