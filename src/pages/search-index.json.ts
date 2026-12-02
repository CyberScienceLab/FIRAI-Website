// The header search's index, served as one static file (/search-index.json)
// that the search box fetches on first use, instead of being inlined into
// every page.
import { searchIndex } from "../lib/firai";

export function GET() {
  return new Response(JSON.stringify(searchIndex()), {
    headers: { "Content-Type": "application/json" },
  });
}
