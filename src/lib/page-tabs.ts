/**
 * Pages opened as tabs, like a browser's, below the header (PageTabs).
 *
 * The pure part: which tab a URL belongs to, opening, switching, closing,
 * restoring after a reload. Free of React and Next so it can be tested on its
 * own (`npm run test:tabs`).
 *
 * The rules, in the person's words:
 * - Choosing a page from the menu, the search or the account menu opens it in
 *   a tab, or brings its tab forward if it is already open.
 * - A link inside a page moves that tab on, as in a browser — unless the page
 *   it leads to is open in another tab, which is then brought forward instead.
 * - Ctrl/⌘-click or middle-click a link to open it in a tab behind this one.
 * - A tab stays until its × is clicked. Closing the last one leaves Home.
 * - At most MAX_TABS stay open: opening one more closes the least used.
 */

export const MAX_TABS = 12;
export const HOME_URL = "/";

export interface PageTab {
  id: string;
  /** Path and query, as the address bar shows them while the tab is in front. */
  url: string;
  /** The heading its page drew (PageShell); until then the menu's name is shown. */
  title?: string;
  /** Whether its page is in memory. A restored or reloaded tab loads when opened. */
  mounted: boolean;
  /** Bumped by Reload, so the page starts again. */
  nonce: number;
  /** When it was last in front (a counter, not a time), to pick which to close. */
  usedAt: number;
}

/** The tab the next change of address is for, when a click on the strip or the menu sent it. */
export type TabIntent = { id: string } | null;

export interface TabsState {
  tabs: PageTab[];
  /** The tab on show. Moves at once on a click; the address follows. */
  visibleId: string | null;
  /** The tab whose page is at the current address: it is given the live router. */
  liveId: string | null;
  intent: TabIntent;
  /** The address last placed in a tab. */
  trackedUrl: string | null;
  /** Ids handed out so far. */
  seq: number;
  /** Ticks once per change, for `usedAt`. */
  clock: number;
  /**
   * Tabs closed to keep within MAX_TABS, to tell the person; named there as
   * the strip names them. `key` changes each time.
   */
  notice: { key: number; closed: Pick<PageTab, "url" | "title">[] } | null;
}

export interface TabChange {
  state: TabsState;
  /** Where the router must go for the change to finish, if anywhere. */
  navigate: string | null;
}

export function emptyTabs(): TabsState {
  return {
    tabs: [],
    visibleId: null,
    liveId: null,
    intent: null,
    trackedUrl: null,
    seq: 0,
    clock: 0,
    notice: null,
  };
}

/** The path of a URL, without its query or fragment. */
export function pathOf(url: string): string {
  const path = url.split(/[?#]/, 1)[0];
  return path || "/";
}

function hasQuery(url: string): boolean {
  const query = url.split("#", 1)[0].split("?")[1];
  return Boolean(query);
}

function findByPath(tabs: PageTab[], path: string): PageTab | undefined {
  return tabs.find((tab) => pathOf(tab.url) === path);
}

/**
 * Keep at most MAX_TABS, closing the least recently used first. Tabs in
 * `keep` are never closed (the one in front, the one being opened).
 */
function withinLimit(
  tabs: PageTab[],
  keep: (string | null)[],
  notice: TabsState["notice"],
): { tabs: PageTab[]; notice: TabsState["notice"] } {
  if (tabs.length <= MAX_TABS) return { tabs, notice };
  const closable = tabs
    .filter((tab) => !keep.includes(tab.id))
    .sort((a, b) => a.usedAt - b.usedAt)
    .slice(0, tabs.length - MAX_TABS);
  const closed = new Set(closable.map((tab) => tab.id));
  return {
    tabs: tabs.filter((tab) => !closed.has(tab.id)),
    notice: { key: (notice?.key ?? 0) + 1, closed: closable.map(({ url, title }) => ({ url, title })) },
  };
}

/**
 * The address changed: put it in a tab. Runs while rendering, so it must be
 * pure — the same state and URL always give the same answer.
 */
export function onUrl(state: TabsState, url: string): TabsState {
  if (state.trackedUrl === url) return state;
  const path = pathOf(url);
  const clock = state.clock + 1;
  const intent = state.intent;
  const intended = intent ? state.tabs.find((tab) => tab.id === intent.id) : undefined;
  const samePage = findByPath(state.tabs, path);
  const live = state.tabs.find((tab) => tab.id === state.liveId);

  let tabs = state.tabs;
  let seq = state.seq;
  let targetId: string;
  if (intended && pathOf(intended.url) === path) {
    targetId = intended.id;
  } else if (samePage) {
    // Already open somewhere: that tab comes forward rather than a second copy.
    targetId = samePage.id;
  } else if (intended) {
    // The tab's page sent it on (a redirect): it moves with it.
    targetId = intended.id;
  } else if (live) {
    // A link inside the page: the tab moves on, as a browser tab does.
    targetId = live.id;
  } else {
    seq += 1;
    targetId = `tab-${seq}`;
    tabs = [...tabs, { id: targetId, url, mounted: true, nonce: 0, usedAt: clock }];
  }

  tabs = tabs.map((tab) =>
    tab.id === targetId
      ? {
          ...tab,
          url,
          mounted: true,
          usedAt: clock,
          // A new page draws its own heading; a new query keeps the page's.
          title: pathOf(tab.url) === path ? tab.title : undefined,
        }
      : tab,
  );
  const limited = withinLimit(tabs, [targetId], state.notice);
  return {
    ...state,
    tabs: limited.tabs,
    notice: limited.notice,
    liveId: targetId,
    visibleId: targetId,
    intent: null,
    trackedUrl: url,
    seq,
    clock,
  };
}

/**
 * Bring a tab forward. It shows at once — its page is still in memory — and
 * the router is sent to its address so the rest of the shell follows.
 */
export function activateTab(state: TabsState, id: string, url?: string): TabChange {
  const tab = state.tabs.find((candidate) => candidate.id === id);
  if (!tab) return { state, navigate: null };
  const target = url ?? tab.url;
  const clock = state.clock + 1;
  const tabs = state.tabs.map((candidate) =>
    candidate.id === id ? { ...candidate, usedAt: clock } : candidate,
  );
  if (tab.id === state.liveId && target === state.trackedUrl) {
    // Already the page at the address. If another switch is still loading,
    // going here again overtakes it.
    const overtaking = state.visibleId !== state.liveId;
    return {
      state: { ...state, tabs, clock, visibleId: id, intent: null },
      navigate: overtaking ? target : null,
    };
  }
  return {
    state: { ...state, tabs, clock, visibleId: id, intent: { id } },
    navigate: target,
  };
}

/**
 * Open a page in a tab: bring its tab forward if it is open, else add one.
 * `background` adds it behind the current tab without showing it, as
 * Ctrl-click does in a browser; `title` names it until its page is opened and
 * names itself (the link's own words — a person's name rather than "Directory").
 */
export function openTab(state: TabsState, url: string, background = false, title?: string): TabChange {
  const existing = findByPath(state.tabs, pathOf(url));
  if (existing) {
    if (background) return { state, navigate: null };
    // A plain menu link brings the tab back as it was left (its filters in the
    // query included); a link that carries a query of its own applies it.
    return activateTab(state, existing.id, hasQuery(url) ? url : existing.url);
  }
  const seq = state.seq + 1;
  const clock = state.clock + 1;
  const name = title?.trim().slice(0, 80);
  const tab: PageTab = { id: `tab-${seq}`, url, mounted: false, nonce: 0, usedAt: clock, ...(name ? { title: name } : {}) };
  // From a link, next to the tab it came from; from the menu, at the end.
  const after = state.tabs.findIndex((candidate) => candidate.id === state.visibleId);
  const at = background && after >= 0 ? after + 1 : state.tabs.length;
  const added = [...state.tabs.slice(0, at), tab, ...state.tabs.slice(at)];
  const limited = withinLimit(added, [tab.id, state.visibleId, state.liveId], state.notice);
  const next = { ...state, tabs: limited.tabs, notice: limited.notice, seq, clock };
  if (background) return { state: next, navigate: null };
  return {
    state: { ...next, visibleId: tab.id, intent: { id: tab.id } },
    navigate: url,
  };
}

/**
 * Close tabs. Closing the one in front brings forward its right-hand
 * neighbour (else its left), as browsers do; closing them all leaves Home.
 */
export function closeTabs(state: TabsState, ids: string[]): TabChange {
  const closing = new Set(ids.filter((id) => state.tabs.some((tab) => tab.id === id)));
  if (closing.size === 0) return { state, navigate: null };
  const remaining = state.tabs.filter((tab) => !closing.has(tab.id));

  if (remaining.length === 0) {
    // Home on its own is where closing stops: there is nothing to fall back to.
    if (state.trackedUrl !== null && pathOf(state.trackedUrl) === HOME_URL) return { state, navigate: null };
    const seq = state.seq + 1;
    const clock = state.clock + 1;
    const home: PageTab = { id: `tab-${seq}`, url: HOME_URL, mounted: false, nonce: 0, usedAt: clock };
    return {
      state: {
        ...state,
        tabs: [home],
        seq,
        clock,
        visibleId: home.id,
        liveId: null,
        intent: { id: home.id },
      },
      navigate: HOME_URL,
    };
  }

  const liveId = state.liveId !== null && closing.has(state.liveId) ? null : state.liveId;
  const next = { ...state, tabs: remaining, liveId };
  if (state.visibleId === null || !closing.has(state.visibleId)) return { state: next, navigate: null };

  const index = state.tabs.findIndex((tab) => tab.id === state.visibleId);
  const neighbour =
    state.tabs.slice(index + 1).find((tab) => !closing.has(tab.id)) ??
    [...state.tabs.slice(0, index)].reverse().find((tab) => !closing.has(tab.id));
  return activateTab(next, (neighbour ?? remaining[0]).id);
}

/** Every tab but this one. */
export function othersThan(state: TabsState, id: string): string[] {
  return state.tabs.filter((tab) => tab.id !== id).map((tab) => tab.id);
}

/** The tabs to the right of this one. */
export function rightOf(state: TabsState, id: string): string[] {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  return index < 0 ? [] : state.tabs.slice(index + 1).map((tab) => tab.id);
}

/** Every tab but Home, which is kept so closing all leaves somewhere to be. */
export function allButHome(state: TabsState): string[] {
  const home = findByPath(state.tabs, HOME_URL);
  return state.tabs.filter((tab) => tab !== home).map((tab) => tab.id);
}

/**
 * Start a tab's page again. The tab in front is remounted at once; one
 * behind is dropped from memory and loads afresh when next opened.
 */
export function reloadTab(state: TabsState, id: string): TabsState {
  return {
    ...state,
    tabs: state.tabs.map((tab) =>
      tab.id === id ? { ...tab, nonce: tab.nonce + 1, mounted: tab.id === state.liveId && tab.mounted } : tab,
    ),
  };
}

/**
 * A tab behind asked the router to go somewhere — a search box writing its
 * words into the address after a pause, a save that opens the new record.
 * It must not pull the person away from the tab in front, so the address is
 * kept on the tab and the router goes there when the tab is next opened.
 *
 * `samePageOnly` is for the tab in front writing its own query: kept at once,
 * so a switch before the address catches up does not lose it. A move to
 * another page there is the router's to place (onUrl).
 */
export function retargetTab(
  state: TabsState,
  id: string,
  url: string,
  options?: { samePageOnly?: boolean },
): TabsState {
  const tab = state.tabs.find((candidate) => candidate.id === id);
  if (!tab || tab.url === url) return state;
  const samePage = pathOf(tab.url) === pathOf(url);
  if (options?.samePageOnly && !samePage) return state;
  return {
    ...state,
    tabs: state.tabs.map((candidate) =>
      candidate === tab ? { ...tab, url, title: samePage ? tab.title : undefined } : candidate,
    ),
  };
}

/**
 * Tabs paused (the window narrowed to phone width): every page leaves memory
 * and the list stays. When tabs resume, the page at the address takes its tab
 * again and the rest load when opened, as after a reload.
 */
export function unloadTabs(state: TabsState): TabsState {
  if (state.tabs.every((tab) => !tab.mounted) && state.liveId === null && state.trackedUrl === null) return state;
  return {
    ...state,
    tabs: state.tabs.map((tab) => (tab.mounted ? { ...tab, mounted: false } : tab)),
    liveId: null,
    trackedUrl: null,
    intent: null,
  };
}

export function setTabTitle(state: TabsState, id: string, title: string): TabsState {
  const tab = state.tabs.find((candidate) => candidate.id === id);
  if (!tab || tab.title === title) return state;
  return { ...state, tabs: state.tabs.map((candidate) => (candidate === tab ? { ...tab, title } : candidate)) };
}

// ── Kept across a reload of the browser tab ──────────────────────────────

interface SavedTabs {
  tabs: { id: string; url: string; title?: string }[];
  seq: number;
}

export function serialiseTabs(state: TabsState): string {
  const saved: SavedTabs = {
    tabs: state.tabs.map(({ id, url, title }) => (title ? { id, url, title } : { id, url })),
    seq: state.seq,
  };
  return JSON.stringify(saved);
}

/**
 * The tabs saved before a reload, none of them loaded yet: the page at the
 * address loads into its own tab (or a new one), the rest when opened.
 * Anything malformed is dropped rather than trusted.
 */
export function restoreTabs(raw: string | null): TabsState {
  const state = emptyTabs();
  if (!raw) return state;
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return state;
  }
  if (!saved || typeof saved !== "object") return state;
  const { tabs, seq } = saved as Partial<SavedTabs>;
  if (!Array.isArray(tabs)) return state;
  const seen = new Set<string>();
  const restored: PageTab[] = [];
  for (const tab of tabs) {
    if (!tab || typeof tab !== "object") continue;
    const { id, url, title } = tab as SavedTabs["tabs"][number];
    if (typeof id !== "string" || typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) continue;
    if (seen.has(id) || seen.has(`path:${pathOf(url)}`)) continue;
    seen.add(id);
    seen.add(`path:${pathOf(url)}`);
    restored.push({
      id,
      url,
      title: typeof title === "string" && title ? title.slice(0, 200) : undefined,
      mounted: false,
      nonce: 0,
      usedAt: 0,
    });
    if (restored.length === MAX_TABS) break;
  }
  const highest = restored.reduce((max, tab) => {
    const n = Number(tab.id.replace(/^tab-/, ""));
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return {
    ...state,
    tabs: restored,
    seq: Math.max(typeof seq === "number" && Number.isFinite(seq) ? seq : 0, highest),
  };
}

/** Where a person's tabs are kept: per browser tab, per account. */
export function tabsStorageKey(tenantId: string, userId: string): string {
  return `${TABS_STORAGE_PREFIX}${tenantId}:${userId}`;
}

export const TABS_STORAGE_PREFIX = "askmira.tabs:";
/** The on/off switch, per browser, like the theme. */
export const TABS_PREFERENCE_KEY = "askmira.tabs";

/** Signing out forgets every account's open tabs in this browser tab. */
export function forgetPageTabs(): void {
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = window.sessionStorage.key(index);
      if (key?.startsWith(TABS_STORAGE_PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: nothing was kept either.
  }
}
