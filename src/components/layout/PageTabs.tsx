"use client";

import { ChevronDown, FileText, LoaderCircle, PanelsTopLeft, RotateCw, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AppRouterContext,
  GlobalLayoutRouterContext,
  LayoutRouterContext,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import {
  PathnameContext,
  PathParamsContext,
  SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import React, {
  createContext,
  forwardRef,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/context/AuthContext";
import { useIsMobile } from "@/hooks/useIsMobile";
import { resolvePage } from "@/lib/access";
import { useT } from "@/lib/i18n";
import {
  activateTab,
  allButHome,
  closeTabs,
  emptyTabs,
  HOME_URL,
  MAX_TABS,
  onUrl,
  openTab,
  othersThan,
  pathOf,
  reloadTab,
  restoreTabs,
  retargetTab,
  rightOf,
  serialiseTabs,
  setTabTitle,
  TABS_PREFERENCE_KEY,
  unloadTabs,
  tabsStorageKey,
  type PageTab,
  type TabChange,
  type TabsState,
} from "@/lib/page-tabs";
import { cn } from "@/lib/utils";

/*
 * Pages as tabs, below the header, like a browser's — so a half-filled form
 * in one tab is still there after looking something up in another.
 *
 * Which tab an address belongs to is decided in `lib/page-tabs.ts`. This file
 * keeps every open tab's page mounted, hidden while it is behind, and gives
 * each its own view of the router: the tab in front sees the live one; a tab
 * behind keeps seeing the address it was left at. Without that, every hidden
 * page would re-render as whatever page is in front (Next hands the same
 * `children` to all of them and reads the route from context). A tab behind
 * also has a router of its own that cannot move the address (see PaneRouter).
 *
 * The contexts come from Next's internals, which are not a public API. If a
 * Next upgrade moves them, `useContext` below finds nothing, tabs are
 * switched off (`available` is false), and the portal works as before.
 */

// ── The router, as one tab sees it ───────────────────────────────────────

interface RouterView {
  layout: React.ContextType<typeof LayoutRouterContext>;
  global: React.ContextType<typeof GlobalLayoutRouterContext>;
  pathname: React.ContextType<typeof PathnameContext>;
  search: React.ContextType<typeof SearchParamsContext>;
  params: React.ContextType<typeof PathParamsContext>;
}

function useRouterView(): RouterView {
  return {
    layout: useContext(LayoutRouterContext),
    global: useContext(GlobalLayoutRouterContext),
    pathname: useContext(PathnameContext),
    search: useContext(SearchParamsContext),
    params: useContext(PathParamsContext),
  };
}

function RouterViewProvider({ view, children }: { view: RouterView; children: React.ReactNode }) {
  return (
    <GlobalLayoutRouterContext.Provider value={view.global}>
      <LayoutRouterContext.Provider value={view.layout}>
        <PathnameContext.Provider value={view.pathname}>
          <SearchParamsContext.Provider value={view.search}>
            <PathParamsContext.Provider value={view.params}>{children}</PathParamsContext.Provider>
          </SearchParamsContext.Provider>
        </PathnameContext.Provider>
      </LayoutRouterContext.Provider>
    </GlobalLayoutRouterContext.Provider>
  );
}

function addressOf(view: RouterView): string | null {
  if (view.pathname === null) return null;
  const query = view.search?.toString() ?? "";
  return query ? `${view.pathname}?${query}` : view.pathname;
}

// ── State and actions ────────────────────────────────────────────────────

interface TabsView {
  /** Tabs can be used here: a wide screen, and a router this file can read. */
  available: boolean;
  /** The person's switch. */
  enabled: boolean;
  /** Both: pages are opening in tabs now. */
  active: boolean;
  state: TabsState;
  setEnabled: (on: boolean) => void;
}

interface TabActions {
  active: boolean;
  /** Open a page in a tab (or bring its tab forward). Plain navigation when tabs are off. */
  openPage: (href: string, options?: { background?: boolean; title?: string }) => void;
  activate: (id: string) => void;
  close: (ids: string[]) => void;
  reload: (id: string) => void;
  setTitle: (id: string, title: string) => void;
  /** A tab behind wants a new address: keep it for when the tab is opened. */
  retarget: (id: string, url: string, options?: { samePageOnly?: boolean }) => void;
}

const TabsViewContext = createContext<TabsView | null>(null);
// Apart from the state, so a page's heading does not re-render on every tab change.
const TabActionsContext = createContext<TabActions | null>(null);
/** The tab a page is drawn in. */
const PaneContext = createContext<string | null>(null);

/** What a link says, to name the tab it opens behind until its page names itself. */
function linkName(anchor: HTMLAnchorElement): string | undefined {
  const label = anchor.getAttribute("aria-label") ?? anchor.getAttribute("title");
  if (label?.trim()) return label.trim();
  // A person's link starts with their avatar's initials; the name comes after.
  const initials = new Set(
    Array.from(anchor.querySelectorAll('[data-slot="avatar"]'), (avatar) => (avatar as HTMLElement).innerText.trim()),
  );
  return anchor.innerText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !initials.has(line));
}

/** The href as a path and query of this site, or null when it leads elsewhere. */
function localAddress(href: string): string | null {
  try {
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export function PageTabsProvider({ children }: { children: React.ReactNode }) {
  const t = useT();
  const router = useRouter();
  const { user, tenant } = useAuth();
  const isMobile = useIsMobile();
  const view = useRouterView();
  const storageKey = user && tenant ? tabsStorageKey(tenant.id, user.id) : null;
  const available = view.layout !== null && !isMobile && storageKey !== null;

  const [enabled, setEnabledState] = useState(false);
  const [state, setState] = useState<TabsState>(emptyTabs);
  const active = enabled && available;

  // The switch is read after mounting: storage is the browser's, and reading
  // it while rendering on the server would hydrate a different page.
  useEffect(() => {
    if (!storageKey) return;
    let on = false;
    let saved: string | null = null;
    try {
      on = window.localStorage.getItem(TABS_PREFERENCE_KEY) === "on";
      saved = window.sessionStorage.getItem(storageKey);
    } catch {
      // Storage blocked: tabs stay off.
    }
    setState(restoreTabs(on ? saved : null));
    setEnabledState(on);
  }, [storageKey]);

  // Paused at phone width: the pages leave memory, the list stays.
  if (enabled && !available && (state.liveId !== null || state.trackedUrl !== null)) {
    setState(unloadTabs(state));
  }

  // The address changed: place it in a tab before anything is drawn, so no
  // frame shows a page in the wrong tab. Pure, so a repeated render is harmless.
  const address = addressOf(view);
  let current = state;
  if (active && address !== null && state.trackedUrl !== address) {
    current = onUrl(state, address);
    setState(current);
  }

  const stateRef = useRef(current);
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);
  const activeRef = useRef(active);
  useLayoutEffect(() => {
    activeRef.current = active;
  }, [active]);

  // ── Scroll: each tab keeps its own ─────────────────────────────────────
  const scrolls = useRef(new Map<string, number>());
  const shownRef = useRef<string | null>(null);
  const rememberScroll = useCallback(() => {
    if (shownRef.current) scrolls.current.set(shownRef.current, window.scrollY);
  }, []);
  useEffect(() => {
    if (!active) return;
    window.addEventListener("scroll", rememberScroll, { passive: true });
    return () => window.removeEventListener("scroll", rememberScroll);
  }, [active, rememberScroll]);
  useLayoutEffect(() => {
    if (!active) {
      shownRef.current = null;
      return;
    }
    if (shownRef.current === state.visibleId) return;
    const first = shownRef.current === null;
    shownRef.current = state.visibleId;
    if (!first && state.visibleId) {
      window.scrollTo({ top: scrolls.current.get(state.visibleId) ?? 0, behavior: "instant" });
    }
  }, [active, state.visibleId]);

  // ── Actions ────────────────────────────────────────────────────────────
  const apply = useCallback(
    (change: TabChange) => {
      rememberScroll();
      stateRef.current = change.state;
      setState(change.state);
      // The tab shows where it was left; the router is not to scroll it.
      if (change.navigate) router.push(change.navigate, { scroll: false });
    },
    [rememberScroll, router],
  );

  const openPage = useCallback(
    (href: string, options?: { background?: boolean; title?: string }) => {
      const local = localAddress(href);
      if (!activeRef.current || local === null) {
        router.push(href);
        return;
      }
      apply(openTab(stateRef.current, local, options?.background, options?.title));
    },
    [apply, router],
  );

  const activate = useCallback((id: string) => apply(activateTab(stateRef.current, id)), [apply]);
  const close = useCallback((ids: string[]) => apply(closeTabs(stateRef.current, ids)), [apply]);
  const reload = useCallback((id: string) => {
    const next = reloadTab(stateRef.current, id);
    stateRef.current = next;
    setState(next);
  }, []);
  const setTitle = useCallback((id: string, title: string) => {
    setState((previous) => setTabTitle(previous, id, title));
  }, []);
  const retarget = useCallback((id: string, url: string, options?: { samePageOnly?: boolean }) => {
    setState((previous) => retargetTab(previous, id, url, options));
  }, []);

  const setEnabled = useCallback(
    (on: boolean) => {
      try {
        window.localStorage.setItem(TABS_PREFERENCE_KEY, on ? "on" : "off");
      } catch {
        // Non-fatal: the switch lasts until the page is reloaded.
      }
      let saved: string | null = null;
      try {
        if (on && storageKey) saved = window.sessionStorage.getItem(storageKey);
      } catch {
        // Storage blocked: start with this page alone.
      }
      setState(restoreTabs(saved));
      setEnabledState(on);
      if (on) {
        toast.success(t("Pages now open in tabs below the header."), {
          description: t("Ctrl-click or middle-click a link to open it in a tab behind this one."),
        });
      }
    },
    [storageKey, t],
  );

  // ── Kept across a reload of this browser tab, per account ─────────────
  useEffect(() => {
    if (!active || !storageKey) return;
    try {
      window.sessionStorage.setItem(storageKey, serialiseTabs(state));
    } catch {
      // Non-fatal: the tabs just will not come back after a reload.
    }
  }, [active, storageKey, state]);

  // Said when opening one more closed the least used.
  const notice = state.notice;
  useEffect(() => {
    if (!notice || notice.closed.length === 0) return;
    const titles = notice.closed.map((tab) => tabLook(tab, t).title);
    toast.info(`${t("Closed")} “${titles.join("”, “")}”`, {
      description: `${t("Up to")} ${MAX_TABS} ${t("tabs stay open. The one used least long ago closes first.")}`,
      // A tab the person did not close themselves: long enough to be read.
      duration: 8000,
    });
  }, [notice, t]);

  // Ctrl/⌘-click or middle-click on any link to a portal page: a tab behind.
  // Captured before Next's Link, which would leave it to the browser.
  useEffect(() => {
    if (!active) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.shiftKey || event.altKey) return;
      const background = event.button === 1 || (event.button === 0 && (event.ctrlKey || event.metaKey));
      if (!background) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if ((anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      const local = localAddress(anchor.href);
      if (local === null || !resolvePage(pathOf(local))) return;
      event.preventDefault();
      openPage(local, { background: true, title: linkName(anchor) });
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, [active, openPage]);

  const tabsView = useMemo<TabsView>(
    () => ({ available, enabled, active, state: current, setEnabled }),
    [available, enabled, active, current, setEnabled],
  );
  const actions = useMemo<TabActions>(
    () => ({ active, openPage, activate, close, reload, setTitle, retarget }),
    [active, openPage, activate, close, reload, setTitle, retarget],
  );

  return (
    <TabsViewContext.Provider value={tabsView}>
      <TabActionsContext.Provider value={actions}>{children}</TabActionsContext.Provider>
    </TabsViewContext.Provider>
  );
}

// ── Hooks and links for the rest of the shell ────────────────────────────

/**
 * Open a page the way the menu does: in a tab when tabs are on, else by
 * navigating. For the header's search and anything else that is not a link.
 */
export function useOpenPage(): (href: string) => void {
  const actions = useContext(TabActionsContext);
  const router = useRouter();
  return useCallback(
    (href: string) => (actions ? actions.openPage(href) : router.push(href)),
    [actions, router],
  );
}

type TabLinkProps = Omit<React.ComponentPropsWithoutRef<typeof Link>, "href"> & { href: string };

/**
 * A menu link: opens its page in a tab when tabs are on. Links inside a page
 * stay plain `Link`s, which move their own tab on, as in a browser.
 */
export const TabLink = forwardRef<HTMLAnchorElement, TabLinkProps>(function TabLink(
  { href, onNavigate, ...props },
  ref,
) {
  const actions = useContext(TabActionsContext);
  return (
    <Link
      ref={ref}
      href={href}
      onNavigate={(event) => {
        onNavigate?.(event);
        if (actions?.active) {
          event.preventDefault();
          actions.openPage(href);
        }
      }}
      {...props}
    />
  );
});

/** Name the tab after the page's own heading (PageShell calls this). */
export function usePageTabTitle(title: string): void {
  const pane = useContext(PaneContext);
  const actions = useContext(TabActionsContext);
  const setTitle = actions?.setTitle;
  useEffect(() => {
    if (pane && setTitle && title) setTitle(pane, title);
  }, [pane, setTitle, title]);
}

// ── The pages ────────────────────────────────────────────────────────────

/**
 * Where the pages go. With tabs off, just the page. With tabs on, every open
 * tab's page, all but the one in front hidden.
 */
export function PageTabsOutlet({ children }: { children: React.ReactNode }) {
  const tabs = useContext(TabsViewContext);
  if (!tabs?.active) return <>{children}</>;
  const { state } = tabs;
  const shown = state.tabs.find((tab) => tab.id === state.visibleId);
  return (
    <>
      {state.tabs.map((tab) =>
        tab.mounted ? (
          <TabPane
            key={`${tab.id}:${tab.nonce}`}
            id={tab.id}
            live={tab.id === state.liveId}
            visible={tab.id === state.visibleId}
          >
            {children}
          </TabPane>
        ) : null,
      )}
      {/* Opened but not loaded yet: a restored tab, or one just opened. */}
      {shown && !shown.mounted ? <PageLoading /> : null}
    </>
  );
}

function PageLoading() {
  return (
    <div role="status" aria-label="Loading page" className="flex flex-col gap-4">
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

/**
 * One tab's page. In front it sees the live router; behind, the router as it
 * was when it was last in front — so it goes on showing its own page, with
 * everything typed into it, while another page is at the address.
 */
const TabPane = memo(function TabPane({
  id,
  live,
  visible,
  children,
}: {
  id: string;
  live: boolean;
  visible: boolean;
  children: React.ReactNode;
}) {
  const current = useRouterView();
  const kept = useRef(current);
  useLayoutEffect(() => {
    if (live) kept.current = current;
  });
  // A page is first drawn while it is the one at the address; until then
  // there is no router of its own to show it with. (Tabs paused at phone
  // width and resumed: the tabs behind wait to be opened.)
  const [started, setStarted] = useState(live);
  if (live && !started) setStarted(true);
  if (!started) return null;
  return (
    <PaneContext.Provider value={id}>
      <PaneRouter id={id} visible={visible}>
        <RouterViewProvider view={live ? current : kept.current}>
          <div data-page-tab={id} hidden={!visible}>
            {children}
          </div>
        </RouterViewProvider>
      </PaneRouter>
    </PaneContext.Provider>
  );
});

/**
 * The router as a tab's page sees it. In front, the real one. Behind, a
 * push or replace — a search box writing its words into the address 300 ms
 * after the last key, a save that then opens the record — must not drag the
 * person back to this tab: the address is kept on the tab instead, and the
 * router goes there when the tab is next opened. Whether the tab is in front
 * is read when the call is made, not when the page last rendered, since the
 * page may hold on to the router (in a timer, after an await).
 */
function PaneRouter({ id, visible, children }: { id: string; visible: boolean; children: React.ReactNode }) {
  const router = useContext(AppRouterContext);
  const actions = useContext(TabActionsContext);
  const inFront = useRef(visible);
  useLayoutEffect(() => {
    inFront.current = visible;
  }, [visible]);
  const paneRouter = useMemo(() => {
    if (!router || !actions) return router;
    // True when the call was kept for later rather than made now.
    const held = (href: string) => {
      const local = localAddress(href);
      // Sign-in and other pages outside the portal still go through.
      if (local === null || !resolvePage(pathOf(local))) return false;
      if (inFront.current) {
        // The page in front writing its own query (a search box): kept on
        // the tab at once, so switching away before the address catches up
        // (a round trip) cannot lose it. A new page is left to the router.
        actions.retarget(id, local, { samePageOnly: true });
        return false;
      }
      actions.retarget(id, local);
      return true;
    };
    return {
      ...router,
      push: (href: string, options?: Parameters<typeof router.push>[1]) => {
        if (!held(href)) router.push(href, options);
      },
      replace: (href: string, options?: Parameters<typeof router.replace>[1]) => {
        if (!held(href)) router.replace(href, options);
      },
      back: () => {
        if (inFront.current) router.back();
      },
      forward: () => {
        if (inFront.current) router.forward();
      },
    };
  }, [router, actions, id]);
  return <AppRouterContext.Provider value={paneRouter}>{children}</AppRouterContext.Provider>;
}

// ── The strip below the header ───────────────────────────────────────────

function tabLook(tab: Pick<PageTab, "url" | "title">, t: (text: string) => string): { title: string; icon: LucideIcon } {
  const resolved = resolvePage(pathOf(tab.url));
  return {
    title: tab.title ?? t(resolved?.page.name ?? "Page"),
    icon: resolved?.page.icon ?? resolved?.section?.icon ?? FileText,
  };
}

/** Home on its own is the one tab that cannot be closed: there is nowhere left to go. */
function closable(state: TabsState, tab: PageTab): boolean {
  return !(state.tabs.length === 1 && pathOf(tab.url) === HOME_URL);
}

export function PageTabStrip() {
  const t = useT();
  const tabs = useContext(TabsViewContext);
  const actions = useContext(TabActionsContext);
  const listRef = useRef<HTMLDivElement>(null);
  const visibleId = tabs?.state.visibleId;

  // The tab in front is never scrolled out of sight.
  useEffect(() => {
    listRef.current?.querySelector('[data-shown="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [visibleId]);

  // A mouse wheel scrolls the strip sideways when it overflows.
  const active = Boolean(tabs?.active);
  useEffect(() => {
    const list = listRef.current;
    if (!list || !active) return;
    const onWheel = (event: WheelEvent) => {
      if (list.scrollWidth <= list.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      list.scrollLeft += event.deltaY;
    };
    list.addEventListener("wheel", onWheel, { passive: false });
    return () => list.removeEventListener("wheel", onWheel);
  }, [active]);

  if (!tabs?.active || !actions) return null;
  const { state } = tabs;

  return (
    <div className="sticky top-[76px] z-30 flex h-11 shrink-0 items-end gap-1 border-b border-border bg-card px-3 md:px-4">
      <nav ref={listRef} aria-label={t("Open pages")} className="no-scrollbar flex min-w-0 flex-1 items-end overflow-x-auto">
        <ul className="flex items-end gap-1">
          {state.tabs.map((tab) => (
            <TabItem key={tab.id} tab={tab} state={state} actions={actions} />
          ))}
        </ul>
      </nav>
      <TabsMenu state={state} actions={actions} onTurnOff={() => tabs.setEnabled(false)} />
    </div>
  );
}

function TabItem({ tab, state, actions }: { tab: PageTab; state: TabsState; actions: TabActions }) {
  const t = useT();
  const router = useRouter();
  const { title, icon: Icon } = tabLook(tab, t);
  const shown = tab.id === state.visibleId;
  const loading = shown && tab.id !== state.liveId;
  const canClose = closable(state, tab);
  const toTheRight = rightOf(state, tab.id).length > 0;

  return (
    <li className="shrink-0">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            data-shown={shown}
            title={title}
            // Middle-click closes, as on a browser's tab strip.
            onMouseDown={(event) => {
              if (event.button === 1) event.preventDefault();
            }}
            onAuxClick={(event) => {
              if (event.button !== 1) return;
              event.preventDefault();
              if (canClose) actions.close([tab.id]);
            }}
            className={cn(
              "group/tab relative flex h-9 w-[200px] max-w-[200px] min-w-[132px] items-center rounded-t-lg border border-b-0 text-[13px] transition-colors",
              shown
                ? "border-border bg-background text-foreground"
                : "border-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground",
            )}
          >
            {shown && (
              <span aria-hidden className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-primary" />
            )}
            {/* Joins the tab in front to the page beneath it. */}
            {shown && <span aria-hidden className="absolute inset-x-0 -bottom-px h-px bg-background" />}
            <Button
              variant="ghost"
              aria-current={shown ? "page" : undefined}
              onClick={() => actions.activate(tab.id)}
              onMouseEnter={() => {
                if (!shown) router.prefetch(tab.url);
              }}
              className={cn(
                "h-full min-w-0 flex-1 justify-start gap-2 rounded-t-lg rounded-b-none px-3 pr-1 text-[13px] text-inherit hover:bg-transparent hover:text-inherit has-[>svg]:px-3 has-[>svg]:pr-1",
                shown ? "font-semibold" : "font-medium",
              )}
            >
              {loading ? (
                <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
              ) : (
                <Icon className={cn("size-4 shrink-0", shown && "text-primary")} />
              )}
              <span className="truncate">{title}</span>
            </Button>
            {canClose && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${t("Close")} ${title}`}
                onClick={() => actions.close([tab.id])}
                className="mr-1.5 size-6 shrink-0 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </Button>
            )}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56">
          <ContextMenuItem onSelect={() => actions.reload(tab.id)}>
            <RotateCw /> {t("Reload tab")}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem disabled={!canClose} onSelect={() => actions.close([tab.id])}>
            <X /> {t("Close tab")}
          </ContextMenuItem>
          <ContextMenuItem
            disabled={state.tabs.length < 2}
            onSelect={() => actions.close(othersThan(state, tab.id))}
          >
            {t("Close other tabs")}
          </ContextMenuItem>
          <ContextMenuItem disabled={!toTheRight} onSelect={() => actions.close(rightOf(state, tab.id))}>
            {t("Close tabs to the right")}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </li>
  );
}

/** Every open tab in a list, for when the strip overflows, and closing many at once. */
function TabsMenu({
  state,
  actions,
  onTurnOff,
}: {
  state: TabsState;
  actions: TabActions;
  onTurnOff: () => void;
}) {
  const t = useT();
  const others = state.visibleId ? othersThan(state, state.visibleId) : [];
  const allClosable = allButHome(state);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("All open tabs")}
          className="mb-1 size-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
        >
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>
          {t("Open tabs")} · {state.tabs.length} / {MAX_TABS}
        </DropdownMenuLabel>
        <div className="max-h-80 overflow-y-auto">
          {state.tabs.map((tab) => {
            const { title, icon: Icon } = tabLook(tab, t);
            const shown = tab.id === state.visibleId;
            return (
              <DropdownMenuItem
                key={tab.id}
                onSelect={() => actions.activate(tab.id)}
                className={cn(shown && "font-semibold text-primary")}
              >
                <Icon />
                <span className="truncate">{title}</span>
              </DropdownMenuItem>
            );
          })}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={others.length === 0} onSelect={() => actions.close(others)}>
          {t("Close other tabs")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={allClosable.length === 0} onSelect={() => actions.close(allClosable)}>
          {t("Close all tabs")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onTurnOff}>
          <PanelsTopLeft /> {t("Stop opening pages in tabs")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The header's switch. Hidden on a phone, where there is no room for a strip. */
export function PageTabsToggle({ className }: { className?: string }) {
  const t = useT();
  const tabs = useContext(TabsViewContext);
  if (!tabs?.available) return null;
  const on = tabs.enabled;
  const label = t(on ? "Stop opening pages in tabs" : "Open pages in tabs");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label={label}
          aria-pressed={on}
          onClick={() => tabs.setEnabled(!on)}
          className={cn(
            className,
            on &&
              "border-brand-200 bg-brand-50 text-primary hover:bg-brand-100 hover:text-primary dark:border-brand-800 dark:bg-brand-900/40 dark:hover:bg-brand-900/60",
          )}
        >
          <PanelsTopLeft />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
