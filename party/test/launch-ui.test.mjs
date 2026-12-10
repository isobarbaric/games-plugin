import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const source = readFileSync(new URL("../public/party.js", import.meta.url), "utf8")
  .replace('import { setupGameBrowser } from "./game-browser.js";', "");

async function page(path = "/", fail = false) {
  const nodes = new Map();
  function element() {
    return {
      hidden: false, disabled: false, dataset: {}, style: {}, children: [],
      addEventListener() {}, setAttribute() {}, append() {}, replaceChildren() {},
      querySelector: () => element(), cloneNode: () => element(), replaceWith() {},
    };
  }
  for (const tag of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
    const node = element();
    node.hidden = /\bhidden\b/.test(tag[0]);
    nodes.set(tag[1], node);
  }
  const messages = new Map();
  const sent = [];
  let leave;
  const room = {
    roomId: "ABCDEF12", sessionId: "one",
    onMessage: (type, callback) => messages.set(type, callback),
    onLeave: callback => { leave = callback; },
    send: (type, value) => sent.push({ type, value }),
  };
  const context = vm.createContext({
    document: { getElementById: id => nodes.get(id), createElement: element, createTextNode: value => value },
    window: { addEventListener() {} }, location: new URL(path, "https://party.example"),
    URL, history: { replaceState() {} }, localStorage: { getItem: () => "" },
    setInterval() {}, setTimeout() {}, clearTimeout() {}, setupGameBrowser() {},
    CloudPartyClient: class {
      async create() { if (fail) throw Error("offline"); return room; }
      async joinById() { return room; }
    },
  });
  vm.runInContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  return { nodes, sent, emit: (type, value) => messages.get(type)(value), leave: () => leave() };
}
const welcome = { session: null, host: "one", people: [], chat: [] };
const game = { session: "round", host: "one", game: { url: "game.html", html: "<p>Game</p>", name: "Game" } };

test("initial markup hides the empty lobby before scripts or connection complete", () => {
  assert.match(html, /id="lobbyPrompt"[^>]*hidden/);
  assert.doesNotMatch(html.match(/<div id="partyStatus"[^>]*>/)[0], /hidden/);
});

test("a selected game stays pending through welcome and duplicate rosters until its session arrives", async () => {
  const p = await page("/?game=selected");
  assert.equal(p.nodes.get("lobbyPrompt").hidden, true);
  p.emit("welcome", { ...welcome, people: [{ id: "one" }] });
  assert.equal(p.nodes.get("lobbyPrompt").hidden, true);
  assert.equal(p.nodes.get("partyStatusText").textContent, "Loading game…");
  p.emit("roster", { people: [{ id: "one" }], host: "one" });
  assert.equal(p.sent.filter(m => m.type === "next_game").length, 1);
  p.emit("session", game);
  assert.equal(p.nodes.get("lobbyPrompt").hidden, true);
  assert.equal(p.nodes.get("partyStatus").hidden, true);
  assert.equal(p.nodes.get("nextGame").disabled, false);
});

test("only a confirmed empty party shows the lobby, including invite links", async () => {
  for (const path of ["/", "/party/ABCDEF12?game=ignored"]) {
    const p = await page(path);
    assert.equal(p.nodes.get("lobbyPrompt").hidden, true);
    p.emit("welcome", welcome);
    assert.equal(p.nodes.get("lobbyPrompt").hidden, false);
    assert.equal(p.nodes.get("partyStatus").hidden, true);
    assert.equal(p.sent.length, 0);
  }
});

test("multiplayer launch waits for players without displaying the empty lobby", async () => {
  const p = await page("/?game=selected&minPlayers=2");
  p.emit("welcome", { ...welcome, people: [{ id: "one" }] });
  assert.equal(p.nodes.get("lobbyPrompt").hidden, true);
  assert.match(p.nodes.get("partyStatusText").textContent, /Invite another player/);
  assert.equal(p.sent.length, 0);
  p.emit("roster", { people: [{ id: "one" }, { id: "two" }], host: "one" });
  assert.equal(p.sent.length, 1);
  assert.equal(p.nodes.get("partyStatusText").textContent, "Loading game…");
});

test("launch failure restores browsing and connection failure replaces the pending status", async () => {
  const p = await page("/?game=selected");
  p.emit("welcome", { ...welcome, people: [{ id: "one" }] });
  p.emit("notice", "Could not load the next game. Try again.");
  assert.equal(p.nodes.get("lobbyPrompt").hidden, false);
  assert.equal(p.nodes.get("nextGame").disabled, false);
  p.leave();
  assert.equal(p.nodes.get("lobbyPrompt").hidden, true);
  assert.match(p.nodes.get("partyStatusText").textContent, /Connection closed/);
  const failed = await page("/?game=selected", true);
  assert.equal(failed.nodes.get("partyStatus").hidden, false);
  assert.match(failed.nodes.get("partyStatusText").textContent, /Could not reach/);
});
