const games = [
  { slug: "quiz-pop", name: "Quiz Pop!", mode: "1–4 players · Trivia", description: "Pick a buzzer and answer six timed questions. Each correct answer earns a point." },
  { slug: "dune-express", name: "Dune Express", mode: "1 player · Runner", description: "Deliver a parcel across Mars. Switch lanes and jump hurdles on the way to the outpost." },
  { slug: "mothwatch", name: "Mothwatch", mode: "1–4 players · Co-op", description: "Build towers together and defend the lantern through five waves of moths." },
  { slug: "racing", name: "Pine Ridge GP", mode: "1–4 players · Racing", description: "Hold the gas, steer through the bends and finish three laps." },
];
const $ = id => document.getElementById(id);

export function setupGameBrowser(playInParty) {
  const dialog = $("gameBrowser");
  const cards = $("gameCards");
  let selected, html, frame, opener;
  let previewLoad;

  function showList() {
    previewLoad?.abort();
    $("previewStage").replaceChildren();
    frame = selected = html = null;
    $("previewPanel").hidden = true;
    $("browserTitle").textContent = "Browse games";
    $("browserStatus").textContent = "";
    cards.hidden = false;
  }

  async function preview(game, button) {
    showList();
    opener = button;
    selected = game;
    cards.hidden = true;
    $("previewPanel").hidden = false;
    $("browserTitle").textContent = game.name;
    $("previewDescription").textContent = game.description;
    $("browserStatus").textContent = "Loading preview…";
    $("playSelection").disabled = true;
    $("backToGames").focus();
    const controller = new AbortController();
    previewLoad = controller;
    try {
      const response = await fetch("/library/" + game.slug + ".txt", {signal: controller.signal});
      if (!response.ok) throw Error();
      const source = await response.text();
      if (controller.signal.aborted) return;
      html = source;
      frame = document.createElement("iframe");
      frame.title = game.name + " preview";
      frame.setAttribute("sandbox", "allow-scripts");
      frame.srcdoc = html;
      $("previewStage").append(frame);
      $("browserStatus").textContent = "";
      $("playSelection").disabled = false;
    } catch {
      if (!controller.signal.aborted) $("browserStatus").textContent = "Couldn’t load the preview. Go back and try again.";
    }
  }

  // Run a private one-player bridge for the preview. Room messages use a different iframe.
  const player = {id: "preview", name: "You", color: "#c2f98a"};
  window.addEventListener("message", event => {
    const msg = event.data;
    if (!frame || event.source !== frame.contentWindow || event.origin !== "null" || msg?.bridge !== "sidequest/1") return;
    const base = {bridge: "sidequest/1", session: "preview", epoch: 1};
    if (msg.type === "ready") {
      frame.contentWindow.postMessage({...base, type: "configure", isHost: true, selfId: player.id,
        participants: [player], connected: [player.id], status: "playing", latest: null}, "*");
    } else if (msg.type === "input" && msg.session === base.session) {
      frame.contentWindow.postMessage({...base, type: "input", id: player.id, value: msg.value}, "*");
    }
  });

  for (const game of games) {
    const card = document.createElement("article");
    const cover = document.createElement("img");
    cover.src = "/library/" + game.slug + ".webp";
    cover.alt = "";
    cover.loading = "lazy";
    const title = document.createElement("h3");
    title.textContent = game.name;
    const mode = document.createElement("p");
    mode.textContent = game.mode;
    const button = document.createElement("button");
    button.textContent = "Preview";
    button.setAttribute("aria-label", "Preview " + game.name);
    button.onclick = () => preview(game, button);
    card.append(cover, title, mode, button);
    cards.append(card);
  }
  $("browseGames").onclick = $("browsePlaying").onclick = () => dialog.showModal();
  $("backToGames").onclick = () => { showList(); opener?.focus(); };
  dialog.addEventListener("close", showList);
  $("playSelection").onclick = async () => {
    const selection = previewLoad;
    $("playSelection").disabled = true;
    $("browserStatus").textContent = "Starting game…";
    try {
      await playInParty(selected.name, html);
      if (!selection.signal.aborted) dialog.close();
    } catch (error) {
      if (selection.signal.aborted) return;
      $("browserStatus").textContent = error.message;
      $("playSelection").disabled = false;
    }
  };
}
