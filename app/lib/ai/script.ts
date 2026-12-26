// The four steps of the AI page, with the visitor's own user name and password in them
import {
  connectionString, defaultChoices, startCommand, staticChoices, type Choices, type Terminal,
} from "../quickStart";

export const modelCommand = `ollama pull nomic-embed-text
pip install pymongo ollama`;

export const scriptFile = "notes.py";
export const runCommand = `python ${scriptFile}`;

/** Null stands for the static page, which shows placeholders */
export function choicesFor(settings: { password: string; terminal: Terminal } | null): Choices {
  return settings ? { ...defaultChoices, ...settings } : staticChoices;
}

export const startStep = (choices: Choices) => startCommand(choices).text;

export const storeStep = (choices: Choices) => `import ollama
from pymongo import MongoClient

client = MongoClient(
    "${connectionString(choices).text}",
    retryWrites=False,  # DocumentDB would apply a repeated write twice
)
db = client.notes_demo

def embed(text):
    result = ollama.embed(model="nomic-embed-text", input=text)
    return result["embeddings"][0]

notes = [
    "DocumentDB is an open-source document database built on PostgreSQL.",
    "Our office is closed on public holidays.",
    "Keep each text chunk next to its embedding so retrieval returns the source.",
]
db.notes.drop()  # start afresh on every run
db.notes.insert_many([{"text": t, "embedding": embed(t)} for t in notes])

db.command({
    "createIndexes": "notes",
    "indexes": [{
        "key": {"embedding": "cosmosSearch"},
        "name": "vector_idx",
        "cosmosSearchOptions": {
            "kind": "vector-hnsw",
            "similarity": "COS",
            "dimensions": 768,  # nomic-embed-text output size
        },
    }],
})`;

export const askStep = `question = "Which database runs on Postgres?"
results = db.notes.aggregate([
    {"$vectorSearch": {
        "queryVector": embed(question),
        "path": "embedding",
        "limit": 2,
    }},
    {"$project": {
        "_id": 0,
        "text": 1,
        "score": {"$meta": "searchScore"},
    }},
])
for note in results:
    print(f"{note['score']:.2f}  {note['text']}")`;

/** What the script prints with nomic-embed-text, from a real run */
export const answerLines = [
  "0.75  DocumentDB is an open-source document database built on PostgreSQL.",
  "0.48  Our office is closed on public holidays.",
];
