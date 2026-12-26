const key = "documentdb.recent-searches";
const limit = 4;

// Storage can be switched off or full; search works without it
export function recentSearches(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string").slice(0, limit) : [];
  } catch {
    return [];
  }
}

export function rememberSearch(query: string) {
  const text = query.trim();
  if (!text) return;
  const others = recentSearches().filter((item) => item.toLowerCase() !== text.toLowerCase());
  try {
    localStorage.setItem(key, JSON.stringify([text, ...others].slice(0, limit)));
  } catch {}
}

export function forgetSearches() {
  try {
    localStorage.removeItem(key);
  } catch {}
}
