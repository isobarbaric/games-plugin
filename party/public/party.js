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
let toastTimer, uploadSession;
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
  function () {
    const origin = new URL(document.referrer).origin;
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
  ")();<\/script>";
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
    isHost: room.sessionId === session.host,
    connected: players.map((p) => p.id),
  });
}
function setSession(data) {
  const changed = data.session !== session?.session;
  session = { ...data };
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
  $("gameName").textContent = data.game?.name || "Party screen";
  $("version").hidden = !data.game;
  $("version").textContent = data.game ? data.game.version : "";
  const snake = data.game?.name.includes("Neon Snake");
  $("guideTitle").textContent = snake ? "Controls" : "Playing together";
  $("controls").textContent = snake
    ? "Arrow keys or WASD to steer"
    : "Anyone in the party can share a game.";
  document.querySelector(".keys").hidden = !snake;
  $("machine").dataset.session = data.session || "";
  renderMembers();
  renderStatus();
}
function renderStatus() {
  const host = room?.sessionId === session?.host;
  const playing = session?.status === "playing";
  const ended = session?.status === "finished";
  $("cartridges").hidden = !session?.game;
  $("cartridges").disabled = !connected;
  $("start").disabled = !connected || (!!session?.game && (!ended || !host));
  $("start").querySelector("span").textContent = !session?.game
    ? "Upload HTML"
    : ended
      ? "Play again"
      : "In session";
  $("roundStatus").textContent = !connected
    ? "Disconnected"
    : ended
      ? "Round complete"
      : playing
        ? "Session " + session.round + " live"
        : "Waiting for a game";
  const spectator =
    playing && !session.participants.some((p) => p.id === room.sessionId);
  $("roundHint").textContent = spectator
    ? "Watching this session"
    : playing
      ? "Shared party screen"
      : ended
        ? "Replay or share another game"
        : "Upload an HTML file to begin";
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
const avatars = [
  "M3 4h2V2h2v2h2V2h2v2h2v2h1v5h-2v2h-2v-2H6v2H4v-2H2V6h1z M4 6v2h2V6z M10 6v2h2V6z",
  "M4 2h8v2h2v8h-2v2h-2v-2H8v2H6v-2H4v2H2V5h2z M4 6v3h3V6z M9 6v3h3V6z",
  "M6 2h4v2h2v3h2v4h-2v2H4v-2H2V7h2V4h2z M5 7v2h2V7z M9 7v2h2V7z",
  "M4 3h8v2h2v6h-2v2H4v-2H2V5h2z M4 6v3h3V6z M9 6v3h3V6z",
];
const colorOrder = ["#c0fc78", "#bda8ff", "#ffb57a", "#78d9ef"];
function renderMembers() {
  $("count").textContent = players.length + " / 4";
  $("players").replaceChildren();
  for (const p of players) {
    const row = element("div", "person");
    const avatar = element("span", "avatar");
    avatar.style.background = p.color;
    avatar.innerHTML =
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="' +
      avatars[Math.max(0, colorOrder.indexOf(p.color))] +
      '"/></svg>';
    row.append(avatar, element("span", "person-name", p.name));
    if (p.id === room.sessionId) {
      row.append(element("span", "you", "you"));
      const edit = element("button", "edit");
      edit.ariaLabel = "Edit your name";
      edit.innerHTML = '<svg><use href="#edit"/></svg>';
      edit.onclick = () => {
        $("nameInput").value = p.name;
        $("nameDialog").showModal();
        $("nameInput").select();
      };
      row.append(edit);
    }
    if (p.id === session.host) row.append(element("span", "label", "Host"));
    if (scores[p.id] !== undefined)
      row.append(element("span", "score", scores[p.id] + " pt"));
    $("players").append(row);
  }
  $("seats").replaceChildren();
  if (players.length < 4) {
    const remaining = 4 - players.length;
    const seat = element("div", "empty-seat");
    seat.append(
      element("span", "empty-icon", "+"),
      element(
        "span",
        "seat",
        remaining + (remaining === 1 ? " open seat" : " open seats"),
      ),
    );
    $("seats").append(seat);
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
function openUpload() {
  uploadSession = session.session;
  $("rulesFile").value = "";
  $("uploadHint").textContent = session.game
    ? "A new upload starts a fresh game for everyone in this party."
    : "Upload one self-contained HTML file to start a session for everyone.";
  $("library").showModal();
}
$("cartridges").onclick = openUpload;
async function share(html, filename, rulesFile) {
  if (!html.trim() || new Blob([html]).size > 96 * 1024)
    throw Error("Choose a nonempty HTML file under 96 KiB.");
  let rules = null;
  if (rulesFile) {
    if (rulesFile.size > 16 * 1024)
      throw Error("Use a rules file under 16 KiB.");
    try {
      rules = JSON.parse(await rulesFile.text());
    } catch {
      throw Error("The rules file must contain valid JSON.");
    }
  }
  const name =
    new DOMParser().parseFromString(html, "text/html").title || filename;
  room.send("cartridge", { expectedSession: uploadSession, name, html, rules });
  $("library").close();
}
$("gameFile").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  try {
    await share(await file.text(), file.name, $("rulesFile").files[0]);
  } catch (error) {
    note(error.message);
  }
};
$("demo").onclick = async () => {
  try {
    const response = await fetch("/games/snake/1/snake.html");
    if (!response.ok) throw Error("Could not load the Snake example.");
    await share(await response.text(), "Neon Snake", null);
  } catch (error) {
    note(error.message);
  }
};
$("start").onclick = () => {
  if (!connected) return;
  if (!session.game) openUpload();
  else room.send("start", session.game.id);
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
$("expandBtn").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $("machine").requestFullscreen();
  } catch {
    note("Fullscreen is unavailable in this browser");
  }
};
$("invite").onclick = async () => {
  const u = new URL(location.href);
  if (["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)) {
    try {
      const data = await fetch("/network").then((r) => r.json());
      if (data.lan) u.hostname = data.lan;
    } catch {}
  }
  $("inviteUrl").value = u.href;
  $("inviteDialog").showModal();
  $("inviteUrl").select();
  $("inviteHelp").textContent =
    u.hostname !== location.hostname
      ? "Friends on the same Wi-Fi can open this link."
      : "Open this link in another browser to join this party.";
};
$("copy").onclick = async () => {
  try {
    if (navigator.clipboard?.writeText)
      await navigator.clipboard.writeText($("inviteUrl").value);
    else {
      $("inviteUrl").select();
      if (!document.execCommand("copy")) throw Error();
    }
    $("inviteDialog").close();
    note("Party link copied");
  } catch {
    $("inviteUrl").select();
    note("Select and copy the invite link");
  }
};
function disconnected(message) {
  connected = false;
  ready = false;
  $("connection").querySelector("span").textContent = "Offline";
  $("invite").disabled = true;
  $("start").disabled = true;
  $("message").disabled = true;
  $("roundStatus").textContent = "Party unavailable";
  $("roundHint").textContent = message;
  $("sessionStatus").textContent = "Disconnected";
  const button = $("start");
  button.disabled = false;
  button.querySelector("span").textContent = "New party";
  button.onclick = () => location.assign("/");
}
async function connect() {
  const client = new Colyseus.Client(location.origin.replace(/^http/, "ws"));
  const code = new URL(location.href).searchParams.get("party");
  const options = { name: localStorage.getItem("sidequest-name") || "" };
  try {
    room = code
      ? await client.joinById(code, options)
      : await client.create("party", options);
    connected = true;
    const url = new URL(location.href);
    url.searchParams.set("party", room.roomId);
    history.replaceState(null, "", url);
    $("roomCode").textContent = "ROOM / " + room.roomId;
    $("sessionStatus").textContent = "Party server online";
    $("connection").querySelector("span").textContent = "Connected";
    $("invite").disabled = false;
    room.onMessage("welcome", (m) => {
      players = m.people;
      m.chat.forEach(chat);
      setSession(m);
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
      sendGame("members", { connected: players.map((p) => p.id) });
    });
    room.onMessage("input", (m) => {
      if (m.session === session.session && m.epoch === session.epoch)
        sendGame("input", m);
    });
    room.onMessage("notice", note);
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
