import express from "express";
import { networkInterfaces } from "node:os";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Room, Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";

const publicDir = fileURLToPath(new URL("./public/", import.meta.url));
const sdk = fileURLToPath(
  new URL("./node_modules/@colyseus/sdk/dist/colyseus.js", import.meta.url),
);
const colors = ["#c0fc78", "#bda8ff", "#ffb57a", "#78d9ef"];
const names = ["Nova", "Orbit", "Comet", "Pixel"];
const cleanText = (value, limit) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";

class Party extends Room {
  maxClients = 4;
  people = new Map();
  chat = [];
  epoch = 0;
  host = null;
  latest = null;
  round = 0;

  onCreate() {
    this.roomId = randomBytes(4).toString("hex").toUpperCase();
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
    this.onMessage("cartridge", (client, choice) => {
      const fail = (msg) => client.send("notice", msg);
      if (choice?.expectedSession !== this.session)
        return fail("The session changed. Choose the file again.");
      if (
        typeof choice.html !== "string" ||
        !choice.html.trim() ||
        Buffer.byteLength(choice.html) > 96 * 1024
      )
        return fail("Choose an HTML file of up to 96 KiB.");
      const rules = choice.rules ?? null;
      const encodedRules = JSON.stringify(rules);
      if (Buffer.byteLength(encodedRules) > 16 * 1024)
        return fail("Rules must fit within 16 KiB.");
      const hash = createHash("sha256")
        .update(JSON.stringify([choice.html, rules]))
        .digest("hex");
      this.game = {
        id: hash,
        version: hash.slice(0, 12),
        url: "cartridge:" + hash,
        html: choice.html,
        rules,
        name: cleanText(choice.name, 48) || "Uploaded game",
      };
      this.host = client.sessionId;
      this.epoch++;
      for (const p of this.people.values()) p.ready = false;
      this.startSession();
      this.addMessage({
        system: true,
        body:
          this.people.get(client.sessionId).name + " shared " + this.game.name,
      });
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
        !this.participants.some((p) => p.id === client.sessionId)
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

  startSession() {
    this.lastHostPulse = Date.now();
    this.round++;
    this.session = randomUUID();
    this.status = "playing";
    this.latest = null;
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
}

const transport = new WebSocketTransport({ maxPayload: 256 * 1024 });
const server = new Server({
  transport,
  greet: false,
  express(app) {
    app.get(/^\/party\/[a-f0-9]{8}\/?$/i, (_req, res) => {
      res.sendFile("index.html", { root: publicDir });
    });
    app.get("/vendor/colyseus.js", (_req, res) => res.sendFile(sdk));
    app.get("/network", (_req, res) => {
      const interfaces = networkInterfaces();
      const addresses = [
        ...(interfaces.en0 || []),
        ...Object.values(interfaces).flat(),
      ];
      const local = addresses.find(
        (a) =>
          a &&
          !a.internal &&
          a.family === "IPv4" &&
          /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
      );
      res.json({ lan: local?.address });
    });
    app.use(express.static(publicDir));
  },
});
server.define("party", Party);
const port = Number(process.env.PORT || 4317);
await server.listen(port, process.env.HOST || "0.0.0.0");
console.log(
  "Sidequest is ready at http://localhost:" + transport.server.address().port,
);
