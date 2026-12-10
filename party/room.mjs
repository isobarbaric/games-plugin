import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";

const colors = ["#c0fc78", "#bda8ff", "#ffb57a", "#78d9ef"];
const names = ["Nova", "Orbit", "Comet", "Pixel"];
const cleanText = (value, limit) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";

export const withParty = Base => class Party extends Base {
  maxClients = 4;
  people = new Map();
  chat = [];
  epoch = 0;
  host = null;
  latest = null;
  round = 0;

  onCreate() {
    this.roomId = this.publicRoomId ?? randomBytes(4).toString("hex").toUpperCase();
    this.game = null;
    this.session = null;
    this.clock.setInterval(() => {
      if (
        this.status === "playing" &&
        Date.now() - this.lastHostPulse > 8000 &&
        [...this.people.values()].some((p) => p.ready && p.id !== this.host)
      ) {
        this.chooseHost(this.host);
        this.roster();
      }
    }, 1000);
    this.onMessage("rename", (client, name) => {
      const person = this.people.get(client.sessionId);
      person.name = cleanText(name, 20) || person.name;
      this.roster();
    });
    this.onMessage("chat", (client, value) => {
      const body = cleanText(value, 400);
      if (!body) return;
      const { name, color } = this.people.get(client.sessionId);
      this.addMessage({ name, color, body });
    });
    this.onMessage("cursor", (client, pos) => {
      if (
        pos !== null &&
        (!Number.isFinite(pos?.x) || !Number.isFinite(pos?.y))
      )
        return;
      const point = pos && {
        x: Math.max(0, Math.min(1, pos.x)),
        y: Math.max(0, Math.min(1, pos.y)),
      };
      this.broadcast(
        "cursor",
        { id: client.sessionId, point },
        { except: client },
      );
    });
    this.onMessage("ready", (client, release) => {
      if (!this.game || release !== this.game.url) return;
      this.people.get(client.sessionId).ready = true;
      if (!this.host) this.chooseHost();
      this.roster();
    });
    this.onMessage("pulse", (client, generation) => {
      if (client.sessionId === this.host && generation === this.epoch)
        this.lastHostPulse = Date.now();
    });
    this.onMessage("next_game", (client, request) => this.playNext(client, request?.session, request?.game));
    this.onMessage("cartridge", (client, choice) => {
      const result = this.publishGame(choice, client.sessionId);
      if (result.error) client.send("notice", result.error);
    });
    this.onMessage("start", (client, gameId) => {
      if (
        client.sessionId === this.host &&
        this.status === "finished" &&
        gameId === this.game?.id
      )
        this.startSession();
    });
    this.onMessage("input", (client, msg) => {
      if (
        this.status !== "playing" ||
        msg?.session !== this.session ||
        !(this.openRoster ? this.people.has(client.sessionId) : this.participants.some((p) => p.id === client.sessionId))
      )
        return;
      this.clients.getById(this.host)?.send("input", {
        session: this.session,
        epoch: this.epoch,
        id: client.sessionId,
        value: msg.value,
      });
    });
    this.onMessage("checkpoint", (client, msg) => {
      if (
        client.sessionId !== this.host ||
        msg?.epoch !== this.epoch ||
        msg.session !== this.session ||
        this.status !== "playing"
      )
        return;
      if (
        !Number.isSafeInteger(msg.tick) ||
        msg.tick <= (this.latest?.tick ?? -1) ||
        !msg.state
      )
        return;
      this.lastHostPulse = Date.now();
      // A cartridge can admit everyone until its host starts the round.
      if (!this.latest) this.openRoster = msg.openRoster === true;
      if (this.openRoster && msg.openRoster !== true) {
        this.participants = [...this.people.values()].map(person => ({ ...person }));
        this.openRoster = false;
      }
      this.latest = { tick: msg.tick, state: msg.state };
      if (msg.finished) this.status = "finished";
      this.broadcast("frame", {
        session: this.session,
        epoch: this.epoch,
        ...this.latest,
        status: this.status,
      });
    });
  }

  async playNext(client, expectedSession, selectedId) {
    if (selectedId !== undefined && (typeof selectedId !== "string" || !/^[a-f0-9-]{36}$/i.test(selectedId))) {
      return client.send("notice", "Invalid catalog game.");
    }
    if (this.loadingNext || expectedSession !== this.session || !this.people.has(client.sessionId)) return;
    if (!this.loadNext) return client.send("notice", "The game catalog is not connected.");
    const roster = [...this.people.keys()];
    this.loadingNext = true;
    try {
      const game = await this.loadNext(roster.length, this.game, selectedId);
      if (!this.people.has(client.sessionId)) return;
      if (this.session !== expectedSession || roster.length !== this.people.size || roster.some(id => !this.people.has(id))) {
        client.send("notice", "The room changed. Choose Play next again.");
        return;
      }
      if (!game) {
        client.send("notice", selectedId ? "This game is unavailable for this party size." : "No other published game supports this party size.");
        return;
      }
      const result = this.publishGame({ expectedSession, name: game.name, html: game.html }, client.sessionId, game.id);
      if (result.error) client.send("notice", result.error);
    } catch (error) {
      console.error("Catalog game load failed", error.message);
      if (this.people.has(client.sessionId)) client.send("notice", "Could not load the next game. Try again.");
    } finally {
      this.loadingNext = false;
    }
  }

  publishGame(choice, uploaderId, catalogId = null) {
    if (choice?.expectedSession !== this.session)
      return {
        status: 409,
        error: "The session changed. Choose the file again.",
      };
    if (typeof choice.html !== "string" || !choice.html.trim())
      return { status: 400, error: "Supply a nonempty HTML document." };
    if (Buffer.byteLength(choice.html) > 96 * 1024)
      return { status: 413, error: "HTML must fit within 96 KiB." };
    const rules = choice.rules ?? null;
    if (Buffer.byteLength(JSON.stringify(rules)) > 16 * 1024)
      return { status: 413, error: "Rules must fit within 16 KiB." };
    const host = uploaderId ?? this.host ?? this.people.keys().next().value;
    if (!this.people.has(host))
      return {
        status: 409,
        error: "Open the party in a browser before uploading.",
      };

    const hash = createHash("sha256")
      .update(JSON.stringify([choice.html, rules]))
      .digest("hex");
    this.game = {
      id: hash,
      catalogId,
      htmlSha256: createHash("sha256").update(choice.html).digest("hex"),
      version: hash.slice(0, 12),
      url: "cartridge:" + hash,
      html: choice.html,
      rules,
      name: cleanText(choice.name, 48) || "Uploaded game",
    };
    this.host = host;
    this.epoch++;
    for (const p of this.people.values()) p.ready = false;
    this.startSession();
    const author = uploaderId ? this.people.get(uploaderId).name : "API";
    this.addMessage({
      system: true,
      body: author + " shared " + this.game.name,
    });
    return {
      status: 201,
      partyId: this.roomId,
      sessionId: this.session,
      version: this.game.version,
    };
  }

  startSession() {
    this.lastHostPulse = Date.now();
    this.round++;
    this.session = randomUUID();
    this.status = "playing";
    this.latest = null;
    this.openRoster = false;
    this.participants = [...this.people.values()].map((p) => ({ ...p }));
    this.broadcast("session", this.info());
    this.roster();
  }
  info() {
    return {
      session: this.session,
      epoch: this.epoch,
      host: this.host,
      game: this.game,
      status: this.status || "lobby",
      round: this.round,
      participants: this.participants || [],
      latest: this.latest,
    };
  }
  roster() {
    this.broadcast("roster", {
      people: [...this.people.values()],
      host: this.host,
      epoch: this.epoch,
    });
  }
  addMessage(message) {
    const entry = { ...message, id: randomUUID(), time: Date.now() };
    this.chat.push(entry);
    if (this.chat.length > 60) this.chat.shift();
    this.broadcast("message", entry);
  }
  onJoin(client, options) {
    this.emptyTimer?.clear();
    this.autoDispose = false;
    const slot = colors.findIndex(
      (color) => ![...this.people.values()].some((p) => p.color === color),
    );
    const name = cleanText(options.name, 20) || names[slot];
    this.people.set(client.sessionId, {
      id: client.sessionId,
      name,
      color: colors[slot],
      ready: false,
    });
    client.send("welcome", {
      ...this.info(),
      people: [...this.people.values()],
      chat: this.chat,
    });
    this.roster();
    this.addMessage({ system: true, body: name + " joined the party" });
  }
  chooseHost(exclude) {
    const candidates = [...this.people.values()].filter(
      (p) => p.id !== exclude,
    );
    const next = candidates.find((p) => p.ready) || candidates[0];
    this.lastHostPulse = Date.now();
    this.host = next?.id || null;
    this.epoch++;
    this.broadcast("authority", this.info());
  }
  onLeave(client) {
    const member = this.people.get(client.sessionId);
    this.people.delete(client.sessionId);
    if (!this.people.size) {
      // Keep a lone participant's deep link usable across a page refresh.
      this.emptyTimer = this.clock.setTimeout(() => {
        this.autoDispose = true;
      }, 30_000);
    }
    if (this.host === client.sessionId) this.chooseHost();
    this.roster();
    if (member)
      this.addMessage({ system: true, body: member.name + " left the party" });
  }
};
