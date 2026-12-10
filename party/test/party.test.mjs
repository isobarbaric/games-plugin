import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Client } from "@colyseus/sdk";

async function startServer(t) {
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(async () => {
    if (server.exitCode !== null) return;
    const stopped = once(server, "exit");
    server.kill("SIGTERM");
    await stopped;
  });
  return new Promise((resolve, reject) => {
    let output = "";
    server.stdout.on("data", (chunk) => {
      output += chunk;
      const match = output.match(
        /Sidequest is ready at http:\/\/localhost:(\d+)/,
      );
      if (match) resolve("ws://127.0.0.1:" + match[1]);
    });
    server.on("error", reject);
    server.once("exit", (code) => reject(Error("Server exited: " + code)));
  });
}
async function player(url, partyId) {
  const api = new Client(url);
  const room = partyId
    ? await api.joinById(partyId)
    : await api.create("party");
  const messages = [];
  room.onMessage("*", (type, data) => messages.push({ type, data }));
  async function take(type, match = () => true) {
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const i = messages.findIndex((m) => m.type === type && match(m.data));
      if (i >= 0) return messages.splice(i, 1)[0].data;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error("Timed out waiting for " + type);
  }
  return { room, take, messages };
}
test(
  "anonymous parties isolate traffic, accept a guest upload, and fence migrated hosts and stale sessions",
  { timeout: 20000 },
  async (t) => {
    const url = await startServer(t);
    const alice = await player(url),
      bob = await player(url, alice.room.roomId),
      other = await player(url);
    const empty = await alice.take("welcome");
    assert.equal(empty.session, null);
    assert.equal(empty.game, null);
    const html = "<title>Fixture</title><output>Shared</output>";
    bob.room.send("cartridge", {
      expectedSession: null,
      html,
      name: "Fixture",
      rules: { speed: 2 },
    });
    const session = await alice.take("session");
    assert.equal(session.host, bob.room.sessionId);
    assert.equal(session.game.html, html);
    assert.deepEqual(session.game.rules, { speed: 2 });
    assert.equal(session.status, "playing");
    const authority = { epoch: session.epoch, session: session.session };
    const accepted = {
      ...authority,
      tick: 1,
      state: { shape: "square", remaining: 3 },
    };
    bob.room.send("checkpoint", accepted);
    assert.deepEqual((await alice.take("frame")).state, accepted.state);
    const late = await player(url, alice.room.roomId);
    const current = await late.take("welcome");
    assert.deepEqual(current.latest, { tick: 1, state: accepted.state });
    alice.room.send("ready", session.game.url);
    // A nonhost sends a frame, then a reliable chat marker on the same socket.
    alice.room.send("checkpoint", { ...accepted, tick: 30 });
    alice.room.send("chat", "barrier");
    await late.take("message", (m) => m.body === "barrier");
    assert(
      !late.messages.some((m) => m.type === "frame" && m.data.tick === 30),
    );
    assert(
      !other.messages.some(
        (m) => m.type === "session" || m.data?.body === "barrier",
      ),
    );
    await bob.room.leave();
    const promotion = await alice.take("authority");
    assert.equal(promotion.host, alice.room.sessionId);
    assert(promotion.epoch > authority.epoch);
    assert.deepEqual(promotion.latest, current.latest);
    alice.room.send("checkpoint", { ...accepted, tick: 40 });
    alice.room.send("checkpoint", {
      ...accepted,
      epoch: promotion.epoch,
      tick: 2,
    });
    assert.equal((await late.take("frame")).tick, 2);
    // A member can replace a live session. The same bytes produce the same version.
    late.room.send("cartridge", {
      expectedSession: session.session,
      html,
      rules: { speed: 2 },
    });
    const replacement = await alice.take("session");
    assert.notEqual(replacement.session, session.session);
    assert.equal(replacement.game.version, session.game.version);
    assert.equal(replacement.latest, null);
    alice.room.send("cartridge", {
      expectedSession: session.session,
      html: "stale",
    });
    assert.match(await alice.take("notice"), /changed/);
    late.room.send("checkpoint", {
      ...accepted,
      epoch: replacement.epoch,
      tick: 80,
    });
    late.room.send("checkpoint", {
      epoch: replacement.epoch,
      session: replacement.session,
      tick: 0,
      state: { start: true },
    });
    assert.equal(
      (await alice.take("frame", (m) => m.session === replacement.session))
        .tick,
      0,
    );
    await Promise.all([
      late.room.leave(),
      alice.room.leave(),
      other.room.leave(),
    ]);
  },
);

test(
  "HTTP uploads start shared sessions without adding a player",
  { timeout: 15000 },
  async (t) => {
    const url = await startServer(t);
    const a = await player(url);
    const b = await player(url, a.room.roomId);
    const endpoint =
      url.replace("ws:", "http:") +
      "/api/parties/" +
      a.room.roomId.toLowerCase() +
      "/games";
    const post = (body, type = "text/html", path = endpoint) =>
      fetch(path, { method: "POST", headers: { "Content-Type": type }, body });
    const first = await post("<h1>Round one</h1>");
    assert.equal(first.status, 201);
    const receipt = await first.json();
    const s = await a.take("session");
    assert.deepEqual(s, await b.take("session"));
    assert.equal(s.participants.length, 2);
    assert.equal(s.host, a.room.sessionId);
    assert.equal(s.game.html, "<h1>Round one</h1>");
    assert.deepEqual(receipt, {
      partyId: a.room.roomId,
      sessionId: s.session,
      version: s.game.version,
    });

    const replacement = {
      expectedSession: s.session,
      html: "<output>Next round</output>",
      rules: { target: 7 },
      name: "Counter",
    };
    assert.equal(
      (await post(JSON.stringify(replacement), "application/json")).status,
      201,
    );
    const next = await a.take("session");
    assert.equal(next.host, s.host);
    assert.deepEqual(next.game.rules, replacement.rules);
    assert.equal(next.game.name, "Counter");
    assert.equal(
      (await post(JSON.stringify(replacement), "application/json")).status,
      409,
    );
    assert.equal((await post("  ")).status, 400);
    assert.equal((await post("x".repeat(96 * 1024 + 1))).status, 413);
    assert.equal((await post("{", "application/json")).status, 400);
    assert.equal((await post("hello", "text/plain")).status, 415);
    assert.equal(
      (
        await post(
          "test",
          "text/html",
          endpoint.replace(a.room.roomId.toLowerCase(), "missing"),
        )
      ).status,
      404,
    );
    const late = await player(url, a.room.roomId);
    assert.equal((await late.take("welcome")).session, next.session);
    await Promise.all([a.room.leave(), b.room.leave(), late.room.leave()]);
  },
);

test("concurrent opens of a missing invite create one lobby and preserve its capacity", async t => {
  const url = await startServer(t);
  const id = "ABC1DEF2";
  const endpoint = url.replace("ws:", "http:") + "/api/parties/" + id + "/join";
  const reserve = () => fetch(endpoint, {method:"POST"});

  const responses = await Promise.all([reserve(), reserve(), reserve(), reserve()]);
  const seats = [];
  for (const response of responses) {
    assert.equal(response.status, 200);
    const seat = await response.json();
    assert.equal(seat.roomId, id);
    seats.push(seat);
  }
  assert.equal((await reserve()).status, 409);
  const clients = [];
  try {
    for (const seat of seats) {
      const room = await new Client(url).consumeSeatReservation(seat);
      room.onMessage("*", () => {});
      clients.push(room);
    }
    const relay = onceChat(clients[1]);
    clients[0].send("chat", "same lobby");
    assert.equal((await relay).body, "same lobby");
  } finally {
    await Promise.all(clients.map(room => room.leave()));
  }
});
function onceChat(room) {
  return new Promise(resolve => {
    const off = room.onMessage("message", message => {
      if (!message.system) { off(); resolve(message); }
    });
  });
}

test("a game can accept joins until Start and keep later arrivals spectating", async (t) => {
  const url = await startServer(t);
  const host = await player(url);
  host.room.send("cartridge", { expectedSession: null, name: "Lobby", html: "<title>Lobby</title>" });
  const { epoch, session } = await host.take("session");
  host.room.send("checkpoint", { epoch, session, tick: 0, openRoster: true, state: { waiting: true } });
  await host.take("frame");
  const guest = await player(url, host.room.roomId);
  guest.room.send("input", { session, value: "start" });
  assert.equal((await host.take("input")).id, guest.room.sessionId);
  host.room.send("checkpoint", { epoch, session, tick: 1, state: { waiting: false } });
  await host.take("frame");
  const spectator = await player(url, host.room.roomId);
  guest.room.send("input", { session, value: "build" });
  assert.equal((await host.take("input")).value, "build");
  spectator.room.send("input", { session, value: "spectator move" });
  spectator.room.send("chat", "input barrier");
  await host.take("message", m => m.body === "input barrier");
  assert.equal(host.messages.some(m => m.type === "input" && m.data.id === spectator.room.sessionId), false);
  await Promise.all([host.room.leave(), guest.room.leave(), spectator.room.leave()]);
});
