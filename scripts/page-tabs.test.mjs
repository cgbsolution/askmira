// Pages as tabs: which tab an address belongs to (src/lib/page-tabs.ts).
// Run: npm run test:tabs   (Node's own test runner; Node strips the types.)
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  activateTab,
  allButHome,
  closeTabs,
  emptyTabs,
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
  unloadTabs,
} from "../src/lib/page-tabs.ts";

const urls = (state) => state.tabs.map((tab) => tab.url);
const visible = (state) => state.tabs.find((tab) => tab.id === state.visibleId);
const live = (state) => state.tabs.find((tab) => tab.id === state.liveId);

/** Open a page from the menu and let the router arrive there. */
function open(state, url) {
  const change = openTab(state, url);
  return change.navigate ? onUrl(change.state, change.navigate) : change.state;
}

/** Click a tab on the strip and let the router arrive. */
function click(state, id) {
  const change = activateTab(state, id);
  return change.navigate ? onUrl(change.state, change.navigate) : change.state;
}

test("the first address becomes a tab, in front, with the live page", () => {
  const state = onUrl(emptyTabs(), "/people");
  assert.deepEqual(urls(state), ["/people"]);
  assert.equal(state.visibleId, state.liveId);
  assert.equal(live(state).mounted, true);
});

test("a link inside a page moves its tab on, like a browser tab", () => {
  let state = onUrl(emptyTabs(), "/people/new");
  state = setTabTitle(state, state.liveId, "Add employee");
  const id = state.liveId;
  state = onUrl(state, "/people/123");
  assert.deepEqual(urls(state), ["/people/123"]);
  assert.equal(state.liveId, id);
  // The old page's heading would be wrong now; the new page draws its own.
  assert.equal(live(state).title, undefined);
});

test("a new query keeps the tab and its heading", () => {
  let state = onUrl(emptyTabs(), "/people");
  state = setTabTitle(state, state.liveId, "Directory");
  state = onUrl(state, "/people?search=raj");
  assert.deepEqual(urls(state), ["/people?search=raj"]);
  assert.equal(live(state).title, "Directory");
});

test("opening a page from the menu shows its tab at once, then loads it there", () => {
  let state = onUrl(emptyTabs(), "/");
  const change = openTab(state, "/leave");
  assert.equal(change.navigate, "/leave");
  // In front before the router arrives, not yet loaded.
  assert.equal(visible(change.state).url, "/leave");
  assert.equal(visible(change.state).mounted, false);
  assert.equal(live(change.state).url, "/");
  state = onUrl(change.state, "/leave");
  assert.deepEqual(urls(state), ["/", "/leave"]);
  assert.equal(state.liveId, state.visibleId);
  assert.equal(live(state).mounted, true);
});

test("opening a page that is already open brings its tab back as it was left", () => {
  let state = onUrl(emptyTabs(), "/people?search=raj");
  state = open(state, "/leave");
  const change = openTab(state, "/people");
  // Its filters came back with it.
  assert.equal(change.navigate, "/people?search=raj");
  state = onUrl(change.state, change.navigate);
  assert.equal(state.tabs.length, 2);
  assert.equal(visible(state).url, "/people?search=raj");
});

test("a menu link that carries its own query applies it to the open tab", () => {
  let state = onUrl(emptyTabs(), "/people?search=raj");
  state = open(state, "/leave");
  state = open(state, "/people?search=amit");
  assert.deepEqual(urls(state), ["/people?search=amit", "/leave"]);
});

test("a link to a page open in another tab brings that tab forward", () => {
  let state = onUrl(emptyTabs(), "/people");
  const list = state.liveId;
  state = open(state, "/people/123");
  const profile = state.liveId;
  // "Back to the directory" inside the profile.
  state = onUrl(state, "/people");
  assert.equal(state.visibleId, list);
  assert.deepEqual(urls(state), ["/people", "/people/123"]);
  assert.notEqual(list, profile);
});

test("the browser's Back after a switch goes back to the earlier tab", () => {
  let state = onUrl(emptyTabs(), "/people");
  const people = state.liveId;
  state = open(state, "/leave");
  state = onUrl(state, "/people");
  assert.equal(state.visibleId, people);
  assert.equal(state.tabs.length, 2);
});

test("Ctrl-click opens a tab behind, next to the current one, without leaving", () => {
  let state = onUrl(emptyTabs(), "/people");
  state = open(state, "/leave");
  state = click(state, state.tabs[0].id);
  const change = openTab(state, "/people/9", true);
  assert.equal(change.navigate, null);
  assert.deepEqual(urls(change.state), ["/people", "/people/9", "/leave"]);
  assert.equal(change.state.visibleId, state.visibleId);
  assert.equal(change.state.tabs[1].mounted, false);
  // Already open: nothing to add.
  assert.equal(openTab(change.state, "/leave", true).state, change.state);
  // Named after the link until its page names itself.
  const named = openTab(state, "/people/10", true, "  Ananya Rao ").state;
  assert.equal(named.tabs.find((tab) => tab.url === "/people/10").title, "Ananya Rao");
});

test("clicking a tab shows it at once and sends the router to its address", () => {
  let state = onUrl(emptyTabs(), "/people?search=raj");
  state = open(state, "/leave");
  const first = state.tabs[0].id;
  const change = activateTab(state, first);
  assert.equal(change.state.visibleId, first);
  assert.equal(change.navigate, "/people?search=raj");
  state = onUrl(change.state, change.navigate);
  assert.equal(state.liveId, first);
});

test("clicking the tab already in front does nothing; clicking back during a switch overtakes it", () => {
  let state = onUrl(emptyTabs(), "/people");
  state = open(state, "/leave");
  const leave = state.liveId;
  assert.equal(activateTab(state, leave).navigate, null);
  const pending = activateTab(state, state.tabs[0].id).state;
  const back = activateTab(pending, leave);
  assert.equal(back.state.visibleId, leave);
  assert.equal(back.navigate, "/leave");
});

test("closing the tab in front brings its right neighbour forward, else its left", () => {
  let state = onUrl(emptyTabs(), "/a");
  state = open(state, "/b");
  state = open(state, "/c");
  state = click(state, state.tabs[1].id);
  let change = closeTabs(state, [state.visibleId]);
  assert.equal(change.navigate, "/c");
  state = onUrl(change.state, change.navigate);
  assert.deepEqual(urls(state), ["/a", "/c"]);
  change = closeTabs(state, [state.visibleId]);
  assert.equal(change.navigate, "/a");
});

test("closing a tab behind changes nothing in front", () => {
  let state = onUrl(emptyTabs(), "/a");
  state = open(state, "/b");
  const change = closeTabs(state, [state.tabs[0].id]);
  assert.equal(change.navigate, null);
  assert.deepEqual(urls(change.state), ["/b"]);
  assert.equal(change.state.visibleId, state.visibleId);
});

test("closing the last tab leaves Home; Home on its own cannot be closed", () => {
  let state = onUrl(emptyTabs(), "/leave");
  const change = closeTabs(state, [state.liveId]);
  assert.equal(change.navigate, "/");
  state = onUrl(change.state, "/");
  assert.deepEqual(urls(state), ["/"]);
  assert.equal(live(state).mounted, true);
  assert.equal(closeTabs(state, [state.liveId]).state, state);
});

test("close others, to the right, and all but Home", () => {
  let state = onUrl(emptyTabs(), "/");
  state = open(state, "/a");
  state = open(state, "/b");
  state = open(state, "/c");
  const a = state.tabs[1].id;
  assert.deepEqual(urls(closeTabs(state, rightOf(state, a)).state), ["/", "/a"]);
  const others = closeTabs(state, othersThan(state, a));
  assert.deepEqual(urls(others.state), ["/a"]);
  assert.equal(others.navigate, "/a");
  const all = closeTabs(state, allButHome(state));
  assert.deepEqual(urls(all.state), ["/"]);
  assert.equal(all.navigate, "/");
});

test(`no more than ${MAX_TABS} tabs: the least used one closes, never the one in front`, () => {
  let state = onUrl(emptyTabs(), "/p0");
  for (let index = 1; index < MAX_TABS; index += 1) state = open(state, `/p${index}`);
  // Use the first tab again, so the second becomes the least used.
  state = click(state, state.tabs[0].id);
  state = setTabTitle(state, state.tabs[1].id, "Second page");
  state = open(state, "/one-more");
  assert.equal(state.tabs.length, MAX_TABS);
  assert.ok(!urls(state).includes("/p1"));
  assert.ok(urls(state).includes("/p0"));
  assert.equal(visible(state).url, "/one-more");
  assert.deepEqual(state.notice.closed, [{ url: "/p1", title: "Second page" }]);
  // Untitled, it is named by the strip (the menu's name), not by its address here.
  const again = open(state, "/two-more");
  assert.deepEqual(again.notice.closed, [{ url: "/p2", title: undefined }]);
  assert.equal(again.notice.key, state.notice.key + 1);
});

test("a tab whose page redirects moves with it", () => {
  let state = onUrl(emptyTabs(), "/");
  const change = openTab(state, "/settings");
  state = onUrl(change.state, "/settings/organisation");
  assert.deepEqual(urls(state), ["/", "/settings/organisation"]);
  assert.equal(state.visibleId, change.state.visibleId);
});

test("reload: the tab in front starts again; one behind is dropped until opened", () => {
  let state = onUrl(emptyTabs(), "/a");
  state = open(state, "/b");
  const behind = state.tabs[0].id;
  state = reloadTab(state, state.liveId);
  assert.equal(live(state).nonce, 1);
  assert.equal(live(state).mounted, true);
  state = reloadTab(state, behind);
  assert.equal(state.tabs[0].mounted, false);
});

test("saved tabs come back unloaded, and the address picks its own tab", () => {
  let state = onUrl(emptyTabs(), "/people");
  state = setTabTitle(state, state.liveId, "Directory");
  state = open(state, "/leave");
  const restored = restoreTabs(serialiseTabs(state));
  assert.deepEqual(urls(restored), ["/people", "/leave"]);
  assert.ok(restored.tabs.every((tab) => !tab.mounted));
  assert.equal(restored.tabs[0].title, "Directory");
  const after = onUrl(restored, "/people");
  assert.equal(after.tabs.length, 2);
  assert.equal(live(after).url, "/people");
  // An address with no saved tab gets a new one, with a fresh id.
  const other = onUrl(restored, "/payroll");
  assert.equal(other.tabs.length, 3);
  assert.equal(new Set(other.tabs.map((tab) => tab.id)).size, 3);
});

test("anything malformed in storage is dropped, not trusted", () => {
  assert.deepEqual(restoreTabs("not json").tabs, []);
  assert.deepEqual(restoreTabs(JSON.stringify({ tabs: "x" })).tabs, []);
  const raw = JSON.stringify({
    tabs: [
      { id: "tab-1", url: "/people" },
      { id: "tab-2", url: "https://evil.example/" },
      { id: "tab-3", url: "//evil.example/" },
      { id: "tab-4", url: "/people?search=x" },
      { id: 5, url: "/leave" },
      null,
      { id: "tab-9", url: "/leave", title: 7 },
    ],
    seq: "high",
  });
  const restored = restoreTabs(raw);
  assert.deepEqual(urls(restored), ["/people", "/leave"]);
  assert.equal(restored.tabs[1].title, undefined);
  assert.equal(restored.seq, 9);
});

test("a tab behind that moves the address keeps it for later instead of pulling the person back", () => {
  let state = onUrl(emptyTabs(), "/people");
  const people = state.liveId;
  // Typed in the directory, then clicked another tab before the search reached the address.
  state = activateTab(open(state, "/approvals"), people).state;
  state = click(state, state.tabs[1].id);
  state = retargetTab(state, people, "/people?search=raj");
  assert.equal(visible(state).url, "/approvals");
  assert.equal(state.trackedUrl, "/approvals");
  // Opening the directory again takes the router to the search it wrote.
  assert.equal(activateTab(state, people).navigate, "/people?search=raj");
});

test("the live tab, once behind, also keeps a new address for later", () => {
  let state = onUrl(emptyTabs(), "/people");
  const people = state.liveId;
  state = open(state, "/approvals");
  state = activateTab(state, people).state; // the switch is still loading
  state = retargetTab(state, state.liveId, "/approvals?tab=done");
  const back = activateTab(state, state.tabs[1].id);
  assert.equal(back.navigate, "/approvals?tab=done");
  // Moving to another page drops the old heading; the new page names it.
  state = setTabTitle(state, people, "Employees");
  assert.equal(retargetTab(state, people, "/people/9").tabs[0].title, undefined);
  assert.equal(retargetTab(state, people, "/people?x=1").tabs[0].title, "Employees");
  assert.equal(retargetTab(state, "nope", "/x"), state);
});

test("the tab in front keeps its own new query at once, but not a move to another page", () => {
  let state = onUrl(emptyTabs(), "/people");
  const people = state.liveId;
  state = retargetTab(state, people, "/people?search=a", { samePageOnly: true });
  assert.equal(live(state).url, "/people?search=a");
  // Switched away before the address caught up: coming back restores the search.
  state = open(state, "/approvals");
  assert.equal(activateTab(state, people).navigate, "/people?search=a");
  assert.equal(retargetTab(state, people, "/people/7", { samePageOnly: true }), state);
  // When the address does catch up, it is the same tab.
  const caught = onUrl(retargetTab(onUrl(emptyTabs(), "/people"), "tab-1", "/people?search=a", { samePageOnly: true }), "/people?search=a");
  assert.equal(caught.tabs.length, 1);
});

test("paused at phone width and resumed: the list stays, only the page at the address loads", () => {
  let state = onUrl(emptyTabs(), "/people");
  state = open(state, "/leave");
  state = unloadTabs(state);
  assert.ok(state.tabs.every((tab) => !tab.mounted));
  assert.equal(state.liveId, null);
  assert.equal(unloadTabs(state), state);
  state = onUrl(state, "/leave");
  assert.deepEqual(urls(state), ["/people", "/leave"]);
  assert.deepEqual(state.tabs.map((tab) => tab.mounted), [false, true]);
});

test("placing an address is pure: the same state and URL give the same answer", () => {
  let state = onUrl(emptyTabs(), "/a");
  state = openTab(state, "/b").state;
  assert.deepEqual(onUrl(state, "/b"), onUrl(state, "/b"));
  assert.equal(onUrl(state, state.trackedUrl), state);
});

test("pathOf drops the query and fragment", () => {
  assert.equal(pathOf("/people?search=a#top"), "/people");
  assert.equal(pathOf("/"), "/");
  assert.equal(pathOf("?x=1"), "/");
});
