// Browsers only remember what was typed into a field (form history / autocomplete)
// when its form is really submitted. The search runs as you type, so the form is
// submitted into a hidden iframe instead: the page stays put and the browser saves
// the query, offering it again the next time the field is focused.

export const SEARCH_HISTORY_TARGET = "mcsrc-search-history";

let searchForm: HTMLFormElement | null = null;

export function setSearchHistoryForm(form: HTMLFormElement | null) {
    searchForm = form;
}

/** Ask the browser to remember the current query, e.g. when a result is opened. */
export function rememberSearchQuery() {
    const input = searchForm?.querySelector("input[name]") as HTMLInputElement | null;
    if (searchForm && input?.value.trim()) {
        searchForm.requestSubmit();
    }
}
