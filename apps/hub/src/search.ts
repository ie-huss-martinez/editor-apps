import { matchesQuery } from "./catalog/tools.ts";

/**
 * The home page's search: it shows the search box, which the page hides
 * until a script can run it, and filters the cards as a person types. Each
 * card carries the words it's found by in `data-search`. Without scripts,
 * the page is the full list.
 *
 * How many cards match is announced politely, once typing pauses, so a
 * screen reader isn't interrupted on every key.
 */

/** How long typing must pause before the count is announced. */
const ANNOUNCE_AFTER_MS = 500;

const search = document.querySelector<HTMLElement>(".app-search");
const input = document.querySelector<HTMLInputElement>(".app-search-input");
const status = document.querySelector<HTMLElement>(".app-search-status");
const cards = [...document.querySelectorAll<HTMLElement>("[data-search]")];
const groups = [...document.querySelectorAll<HTMLElement>(".app-tool-group")];
let announce: ReturnType<typeof setTimeout> | undefined;

function statusText(query: string, shown: number): string {
  if (query === "") return "";
  if (shown === 0) return `No tool matches “${query}”.`;
  return shown === 1 ? "1 tool matches." : `${shown} tools match.`;
}

function filter(): void {
  if (!input || !status) return;
  const query = input.value.trim();
  let shown = 0;
  for (const card of cards) {
    const match = matchesQuery(card.dataset.search ?? "", query);
    card.hidden = !match;
    if (match) shown += 1;
  }
  for (const group of groups) {
    group.hidden = group.querySelector("[data-search]:not([hidden])") === null;
  }
  clearTimeout(announce);
  const text = statusText(query, shown);
  announce = setTimeout(() => {
    status.textContent = text;
  }, ANNOUNCE_AFTER_MS);
}

if (search && input && status) {
  input.addEventListener("input", filter);
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || input.value === "") return;
    // Escape empties the box and shows every card again.
    event.preventDefault();
    input.value = "";
    filter();
  });
  search.hidden = false;
  // A value the browser kept, such as after going back to the page.
  if (input.value !== "") filter();
}
