import { fetchNextGame } from "./catalog-next.mjs";
import express from "express";
import { AsyncLocalStorage } from "node:async_hooks";
import { networkInterfaces } from "node:os";
import { withParty } from "./room.mjs";
import { fileURLToPath } from "node:url";
import { matchMaker, Room, Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";

const publicDir = fileURLToPath(new URL("./public/", import.meta.url));
const sdk = fileURLToPath(
  new URL("./node_modules/@colyseus/sdk/dist/colyseus.js", import.meta.url),
);
const inviteId = new AsyncLocalStorage();
class Party extends withParty(Room) {
  loadNext = process.env.CATALOG_ORIGIN
    ? (count, game, selectedId) => fetchNextGame(process.env.CATALOG_ORIGIN, count, game, selectedId)
    : undefined;

  get publicRoomId() { return inviteId.getStore(); }
}

// Concurrent first visitors must reserve seats in the same new room.
const opening = new Map();
async function reserveInvite(id, options) {
  let pending = opening.get(id);
  if (!pending && !matchMaker.getLocalRoomById(id)) {
    pending = inviteId.run(id, () => matchMaker.createRoom("party", {}))
      .finally(() => opening.delete(id));
    opening.set(id, pending);
  }
  if (pending) await pending;
  return matchMaker.joinById(id, options);
}

const transport = new WebSocketTransport({ maxPayload: 256 * 1024 });
const server = new Server({
  transport,
  greet: false,
  express(app) {
    app.post(/^\/api\/parties\/([a-f0-9]{8})\/join$/i, express.json({limit:"1kb"}), async (req, res) => {
      try {
        const seat = await reserveInvite(req.params[0].toUpperCase(), {name:req.body?.name});
        res.json(seat);
      } catch (error) {
        if (matchMaker.getLocalRoomById(req.params[0].toUpperCase())?.locked)
          return res.status(409).json({error:"Party full."});
        throw error;
      }
    });
    const uploadPath = "/api/parties/:partyId/games";
    app.post(
      uploadPath,
      express.text({ type: "text/html", limit: "96kb" }),
      express.json({ limit: "700kb" }),
      (req, res) => {
        const party = matchMaker.getLocalRoomById(
          req.params.partyId.toUpperCase(),
        );
        if (!(party instanceof Party))
          return res.status(404).json({ error: "Party not found." });

        let choice;
        if (req.is("text/html")) choice = { html: req.body };
        else if (req.is("application/json")) choice = req.body;
        else
          return res
            .status(415)
            .json({ error: "Use text/html or application/json." });
        if (!choice || Array.isArray(choice) || typeof choice !== "object")
          return res
            .status(400)
            .json({
              error: "Supply an HTML document or a JSON object with html.",
            });

        // External publishers can guard a replacement with the previous session ID.
        const result = party.publishGame({
          expectedSession: party.session,
          ...choice,
        });
        const { status, ...body } = result;
        res.status(status).json(body);
      },
      (err, _req, res, next) => {
        if (err.status >= 400 && err.status < 500)
          return res
            .status(err.status)
            .json({
              error:
                err.status === 413
                  ? "Upload too large."
                  : "Invalid request body.",
            });
        next(err);
      },
    );
    app.get(/^\/party\/[a-f0-9]{8}\/?$/i, (_req, res) => {
      res.sendFile("index.html", { root: publicDir });
    });
    app.get(["/room-client.js", "/vendor/colyseus.js"], (_req, res) => res.sendFile(sdk));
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
