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
