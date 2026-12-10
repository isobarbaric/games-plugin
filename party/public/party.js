import { setupGameBrowser } from "./game-browser.js";
const $ = (id) => document.getElementById(id);
let gameFrame = $("game");
const bridge = "sidequest/1";
let room,
  session,
  players = [],
  ready = false,
  scores = {},
  loadedUrl = "",
  connected = false;
const launchUrl = new URL(location.href);
const partyCode = (
  launchUrl.pathname.split("/")[2] || launchUrl.searchParams.get("party")
)?.toUpperCase();
let launch = !partyCode && launchUrl.searchParams.get("game")
  ? {
      game: launchUrl.searchParams.get("game"),
      minPlayers: Number(launchUrl.searchParams.get("minPlayers")) || 1,
      sent: false,
    }
  : null;
let toastTimer;
const markers = new Map();
function note(message) {
  $("toast").textContent = message;
  $("toast").style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").style.display = "none"), 2500);
}
function sendGame(type, data = {}) {
  if (ready)
    gameFrame.contentWindow.postMessage(
      { bridge, type, session: session.session, ...data },
      "*",
    );
}
// Install cursor forwarding for plain HTML as well as bridge-aware games.
const cursorScript =
  "<script>(" +
  function (origin) {
    let last = 0;
    const send = (point) =>
      parent.postMessage(
        { bridge: "sidequest/1", type: "cursor", point },
        origin,
      );
    addEventListener("pointermove", (e) => {
      if (performance.now() - last < 40) return;
      last = performance.now();
      send({ x: e.clientX / innerWidth, y: e.clientY / innerHeight });
    });
    document.documentElement.addEventListener("pointerleave", () => send(null));
  }.toString() +
  ")(" + JSON.stringify(location.origin) + ");<\/script>";
let lastCursor = 0;
$("arena").addEventListener("pointermove", (e) => {
  if (!connected || session?.game || performance.now() - lastCursor < 40)
    return;
  lastCursor = performance.now();
  const rect = $("arena").getBoundingClientRect();
  room.send("cursor", {
    x: (e.clientX - rect.left) / rect.width,
    y: (e.clientY - rect.top) / rect.height,
  });
});
$("arena").addEventListener("pointerleave", () => {
  if (connected) room.send("cursor", null);
});
setInterval(() => {
  if (
    connected &&
    room.sessionId === session?.host &&
    session.status === "playing"
  )
    room.send("pulse", session.epoch);
}, 1500);
function configure() {
  const { session: id, epoch, status, participants, latest, game } = session;
  sendGame("configure", {
    session: id,
    epoch,
    status,
    participants,
    latest,
    rules: game?.rules,
    selfId: room.sessionId,
    isHost: room.sessionId === session.host,
    connected: players.map((p) => p.id),
  });
}
function setSession(data) {
  const changed = data.session !== session?.session;
  session = { ...data };
  if (data.game) launch = null;
  if (changed) {
    scores = {};
    for (const node of markers.values()) node.remove();
    markers.clear();
  }
  if (data.game && (changed || loadedUrl !== data.game.url)) {
    ready = false;
    loadedUrl = data.game.url;
    const fresh = gameFrame.cloneNode(false);
    fresh.hidden = false;
    fresh.srcdoc = data.game.html + cursorScript;
    gameFrame.replaceWith(fresh);
    gameFrame = fresh;
  } else if (data.game) configure();
  if (changed && $("gameBrowser").open) $("gameBrowser").close();
  $("machine").dataset.session = data.session || "";
  renderMembers();
  renderStatus();
}
function renderStatus() {
  const hasGame = Boolean(session?.game);
  const showLobby = connected && Boolean(session) && !hasGame && !launch;
  $("lobbyPrompt").hidden = !showLobby;
  $("partyStatus").hidden = hasGame || showLobby;
  $("partyStatusText").textContent = !connected || !session
    ? "Connecting to party…"
    : launch && !launch.sent && players.length < launch.minPlayers
      ? "Invite another player to start this game."
      : "Loading game…";
  $("browseGames").disabled = !connected;
  $("browsePlaying").hidden = !connected || !session?.game;
  $("nextGame").disabled = !connected || Boolean(launch);
  $("gameTitle").textContent = session?.game?.name || "";
  $("restart").hidden = !connected || !session?.game;
  $("machine").dataset.status = session?.status || "lobby";
  $("machine").dataset.host = session?.host || "";
  $("machine").dataset.epoch = session?.epoch || 0;
  $("machine").dataset.tick = session?.latest?.tick ?? -1;
}
function element(tag, className, content) {
  const node = document.createElement(tag);
  node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}
function renderMembers() {
  $("players").replaceChildren();
  for (const p of players) {
    const row = element("div", "person");
    const avatar = element("span", "avatar");
    avatar.style.background = p.color;
    row.append(avatar);
    if (p.id === room.sessionId) {
      const edit = element("button", "person-name", p.name);
      edit.setAttribute("aria-label", "Edit your name");
      edit.title = "Edit your name";
      edit.onclick = () => {
        $("nameInput").value = p.name;
        $("nameDialog").showModal();
        $("nameInput").select();
      };
      row.append(edit, element("span", "you", "you"));
    } else {
      row.append(element("span", "person-name", p.name));
    }
    if (p.id === session.host) row.append(element("span", "label", "Host"));
    if (scores[p.id] !== undefined)
      row.append(element("span", "score", scores[p.id] + " pt"));
    $("players").append(row);
  }
  for (const [id, node] of markers)
    if (!players.some((p) => p.id === id)) {
      node.remove();
      markers.delete(id);
    }
}
function cursor({ id, point }) {
  let node = markers.get(id);
  if (!point) {
    if (node) node.hidden = true;
    return;
  }
  const member = players.find((p) => p.id === id);
  if (!member) return;
  if (!node) {
    node = element("div", "pointer");
    node.style.setProperty("--pointer", member.color);
    node.innerHTML =
      '<svg viewBox="0 0 16 20"><path d="M1 1v16l4-4 3 6 3-1-3-6h6z"/></svg>';
    node.append(element("small", "", member.name));
    markers.set(id, node);
    $("cursors").append(node);
  }
  node.querySelector("small").textContent = member.name;
  node.hidden = false;
  node.style.left = point.x * 100 + "%";
  node.style.top = point.y * 100 + "%";
}
function chat(entry) {
  const p = element("p", entry.system ? "system" : "");
  if (!entry.system) p.append(element("b", "", entry.name));
  p.append(document.createTextNode(entry.body));
  $("feed").append(p);
  while ($("feed").children.length > 60) $("feed").firstChild.remove();
  $("feed").scrollTop = $("feed").scrollHeight;
}
window.addEventListener("message", (e) => {
  const m = e.data;
  if (
    !connected ||
    !session ||
    e.origin !== "null" ||
    e.source !== gameFrame.contentWindow ||
    m?.bridge !== bridge
  )
    return;
  if (m.type === "ready") {
    ready = true;
    room.send("ready", loadedUrl);
    configure();
    renderStatus();
    return;
  }
  if (m.type === "cursor") {
    room.send("cursor", m.point);
    return;
  }
  if (m.session !== session.session) return;
  if (
    m.type === "checkpoint" &&
    m.epoch === session.epoch &&
    room.sessionId === session.host
  )
    room.send("checkpoint", m);
  if (m.type === "input")
    room.send("input", { session: m.session, value: m.value });
  if (m.type === "summary") {
    const next = m.score || {};
    if (JSON.stringify(scores) !== JSON.stringify(next)) {
      scores = next;
      renderMembers();
    }
  }
});
window.addEventListener("keydown", (e) => {
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.closest("input,textarea,dialog") ||
    document.querySelector("dialog[open]")
  )
    return;
  if (
    [
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "w",
      "a",
      "s",
      "d",
    ].includes(e.key) &&
    session?.status === "playing"
  ) {
    e.preventDefault();
    sendGame("key", { key: e.key });
  }
});
setupGameBrowser(async (name, html) => {
  if (!connected || !session) throw Error("The party has changed. Return to the shared screen.");
  const response = await fetch("/api/parties/" + room.roomId + "/games", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, html, expectedSession: session.session }),
  });
  if (response.status === 409) throw Error("The party has changed. Return to the shared screen.");
  if (!response.ok) throw Error("Couldn’t start this game. Try again.");
});
$("nextGame").onclick = () => room.send("next_game", { session: session?.session ?? null });
$("restart").onclick = () => {
  if (connected && session?.game) {
    const { name, html, rules } = session.game;
    room.send("cartridge", { expectedSession: session.session, name, html, rules });
  }
};
$("chatForm").onsubmit = (e) => {
  e.preventDefault();
  const value = $("message").value.trim();
  if (!connected || !value) return;
  room.send("chat", value);
  $("message").value = "";
};
$("cancelName").onclick = () => $("nameDialog").close();
$("nameForm").onsubmit = (e) => {
  e.preventDefault();
  const n = $("nameInput").value.trim();
  if (!n) return;
  room.send("rename", n);
  localStorage.setItem("sidequest-name", n);
  $("nameDialog").close();
};
async function prepareInvite() {
  const url = new URL(location.href);
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    try {
      const response = await fetch("/network", { signal: AbortSignal.timeout(2000) });
      const { lan } = await response.json();
      if (lan) url.hostname = lan;
    } catch {
      // The current room URL still works if LAN discovery is unavailable.
    }
  }
  $("inviteUrl").value = url.href;
  $("invite").disabled = !connected;
}
$("invite").onclick = async () => {
  const field = $("inviteUrl");
  try {
    await navigator.clipboard.writeText(field.value);
  } catch {
    // On HTTP or with clipboard access blocked, leave the link selected for manual copy.
    $("inviteDialog").showModal();
    field.select();
    try {
      if (!document.execCommand("copy")) return;
    } catch {
      return;
    }
    $("inviteDialog").close();
  }
  note("Party link copied");
};
function disconnected(message) {
  connected = false;
  ready = false;
  $("invite").disabled = true;
  $("browseGames").disabled = true;
  $("browsePlaying").hidden = true;
  $("nextGame").disabled = true;
  $("restart").hidden = true;
  $("message").disabled = true;
  $("offline").querySelector("span").textContent = message;
  $("offline").hidden = false;
  $("lobbyPrompt").hidden = true;
  $("partyStatus").hidden = Boolean(session?.game);
  $("partyStatusText").textContent = message;
}
async function openInvite(client, code, options) {
  if (globalThis.CloudPartyClient) return client.joinById(code, options);
  if (!/^[A-F0-9]{8}$/.test(code)) throw Error("Invalid party ID");
  const response = await fetch("/api/parties/" + code + "/join", {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(options),
  });
  if (!response.ok) throw Error("Party unavailable");
  return client.consumeSeatReservation(await response.json());
}
async function connect() {
  const client = new (globalThis.CloudPartyClient || Colyseus.Client)(location.origin.replace(/^http/, "ws"));
  const code = partyCode;
  const options = { name: localStorage.getItem("sidequest-name") || "" };
  try {
    room = code
      ? await openInvite(client, code, options)
      : await client.create("party", options);
    function launchWhenReady() {
      if (!launch || launch.sent || session?.game || players.length < launch.minPlayers) return;
      launch.sent = true;
      room.send("next_game", {session: null, game: launch.game});
      renderStatus();
    }
    connected = true;
    history.replaceState(null, "", "/party/" + room.roomId);
    $("message").disabled = false;
    void prepareInvite();
    room.onMessage("welcome", (m) => {
      players = m.people;
      m.chat.forEach(chat);
      setSession(m);
      if (launch && players.length < launch.minPlayers) {
        chat({system: true, body: "Invite another player to start this game."});
      }
      launchWhenReady();
    });
    room.onMessage("session", setSession);
    room.onMessage("authority", (m) => {
      const previous = session?.host;
      setSession(m);
      if (previous && m.host !== previous)
        note("Host transferred · round synchronized");
    });
    room.onMessage("roster", (m) => {
      players = m.people;
      if (!session) return;
      session.host = m.host;
      session.epoch = m.epoch;
      renderMembers();
      renderStatus();
      launchWhenReady();
      sendGame("members", { connected: players.map((p) => p.id) });
    });
    room.onMessage("input", (m) => {
      if (m.session === session.session && m.epoch === session.epoch)
        sendGame("input", m);
    });
    room.onMessage("notice", (message) => {
      if (launch?.sent) {
        launch = null;
        renderStatus();
      }
      note(message);
    });
    room.onMessage("cursor", cursor);
    room.onMessage("message", chat);
    room.onMessage("frame", (m) => {
      if (
        m.session !== session.session ||
        m.epoch !== session.epoch ||
        m.tick <= (session.latest?.tick ?? -1)
      )
        return;
      session.latest = { tick: m.tick, state: m.state };
      session.status = m.status;
      sendGame("render", { state: m.state });
      renderStatus();
    });
    room.onLeave(() =>
      disconnected("Connection closed. Open the invite again to rejoin."),
    );
  } catch {
    disconnected(
      code
        ? "Room closed, full, or unavailable."
        : "Could not reach the party server.",
    );
  }
}
connect();
