/**
 * What the gallery's own list does not hold: one short sentence per sample, and
 * a document from the data it ships with. A sample without an entry still
 * appears, with the first sentence of its description and no document.
 */
export type Field = {
  key: string;
  value: unknown;
  /** For a vector, how many numbers it holds, instead of the numbers */
  dimensions?: number;
  /** The filters this field answers */
  shows?: string[];
};

export type SampleDetails = {
  summary: string;
  collection: string;
  /** The ones worth showing. Every stored document has more, at least an _id. */
  fields: Field[];
};

const vector = (dimensions: number): Field => ({ key: "embedding", value: null, dimensions, shows: ["vector-search"] });

export const details: Record<string, SampleDetails> = {
  "personal-memory-mcp-ts": {
    summary: "An MCP server that gives any AI assistant a memory that lasts, and finds things in it by meaning, by word or by tag.",
    collection: "memories",
    fields: [
      { key: "content", value: "Adopted a golden retriever named Luna in March 2026", shows: ["full-text-search"] },
      { key: "category", value: "event" },
      { key: "importance", value: "medium" },
      { key: "tags", value: ["pet", "dog", "luna"] },
      vector(768),
    ],
  },
  "hotel-agent-ts": {
    summary: "Describe the stay you want. The app finds hotels like it, and an agent on your own machine compares them.",
    collection: "hotel_data",
    fields: [
      { key: "HotelName", value: "Lakefront Captain Inn" },
      { key: "Description", value: "A waterfront inn on the shores…" },
      { key: "Rating", value: 4.3 },
      { key: "Address", value: { City: "Tahoe City", StateProvince: "CA" } },
      vector(768),
    ],
  },
  "book-finder-js": {
    summary: "Finds books from a description in plain words, such as “dystopian future with rebellion”.",
    collection: "books",
    fields: [
      { key: "title", value: "1984" },
      { key: "author", value: "George Orwell" },
      { key: "description", value: "In a terrifying dystopian future…" },
      { key: "publishYear", value: 1949 },
      vector(1536),
    ],
  },
  "retail-product-store-js": {
    summary: "A storefront with categories, sorting and keyword search. The pages read their products from a REST API.",
    collection: "products",
    fields: [
      { key: "name", value: "Leather Crossbody Bag" },
      { key: "category", value: "Fashion" },
      { key: "price", value: 89.95 },
      { key: "stock", value: 60 },
      { key: "rating", value: 4.5 },
    ],
  },
  "fraud-detection-agent-py": {
    summary: "Three agents compare a payment with similar ones from the past, then approve it, block it or send it for review.",
    collection: "transactions",
    fields: [
      { key: "merchant", value: "Prestige Timepieces Online" },
      { key: "amount", value: 3750 },
      { key: "is_fraud", value: true },
      { key: "fraud_type", value: "card_not_present" },
      vector(768),
    ],
  },
  "content-semantic-search-py": {
    summary: "Searches articles, blogs and PDFs by meaning. You can add your own .txt and .pdf files.",
    collection: "articles",
    fields: [
      { key: "title", value: "The Lost City of Pompeii…" },
      { key: "author", value: "Dr. Lucia Ferretti" },
      { key: "date", value: "2023-09-18" },
      { key: "content", value: "Ongoing excavations in the Regio IX…" },
      vector(768),
    ],
  },
  "clinical-note-similarity-py": {
    summary: "Finds cases like the one you describe, within a medical specialty if you choose one. All the notes are fictional.",
    collection: "notes",
    fields: [
      { key: "specialty", value: "Orthopedics" },
      { key: "diagnosis", value: "Displaced Distal Radius Fracture" },
      { key: "chief_complaint", value: "Wrist pain and deformity…" },
      { key: "outcome", value: "follow-up" },
      vector(768),
    ],
  },
  "activity-log-fastapi-py": {
    summary: "Takes in a high volume of events, counts them inside the database, and sends errors to clients as they happen.",
    collection: "activities",
    fields: [
      { key: "user_id", value: "user-42" },
      { key: "action", value: "API_CALL", shows: ["aggregation"] },
      { key: "level", value: "ERROR", shows: ["aggregation", "live-updates"] },
      { key: "metadata", value: { endpoint: "/api/checkout", status: 500 } },
    ],
  },
  "contoso-retail-store-ts": {
    summary: "One shop that runs on Azure DocumentDB and on local containers, and switches between them while it is open.",
    collection: "products",
    fields: [
      { key: "sku", value: "HOME-001" },
      { key: "name", value: "Stainless Steel French Press" },
      { key: "price", value: 39.99 },
      { key: "tags", value: ["coffee", "french-press", "kitchen"] },
      vector(768),
    ],
  },
};
