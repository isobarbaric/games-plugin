import { fetchNextGame } from "../catalog-next.mjs";
import { withParty } from "../room.mjs";
import { DurableObject } from "cloudflare:workers";

const maxPayload = 256 * 1024;
const encoder = new TextEncoder();

class SocketTransport {
  handlers = new Map();
  sockets = new Map();
  clients = { getById: id => this.sockets.get(id) };
  onMessage(type, handle) { this.handlers.set(type, handle); }
  broadcast(type, value, {except} = {}) {
    for (const client of this.sockets.values())
      if (client !== except) client.send(type, value);
  }
}
const Room = withParty(SocketTransport);

async function readUpload(request) {
  const type = request.headers.get("content-type")?.split(";")[0].trim();
  if (!["text/html", "application/json"].includes(type))
    return {status:415,error:"Use text/html or application/json."};
  const max = type === "text/html" ? 96 * 1024 : 700 * 1024;
  const reader = request.body?.getReader();
  if (!reader) return {status:400,error:"Missing request body."};
  const chunks = [];
  let size = 0;
  for (;;) {
    const {value, done} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return {status:413,error:"Upload too large."};
    }
    chunks.push(value);
  }
  const text = await new Blob(chunks).text();
  try {
    const choice = type === "text/html" ? {html:text} : JSON.parse(text);
    if (choice && typeof choice === "object" && !Array.isArray(choice)) return {choice};
  } catch {}
  return {status:400,error:"Supply HTML or a JSON object containing html."};
}

export class PartyObject extends DurableObject {
  startRoom(id) {
    const room = new Room();
    room.publicRoomId = id;
    let heartbeat;
    room.clock = {
      setInterval(fn, ms) { heartbeat = setInterval(fn, ms); },
      setTimeout: (fn, ms) => {
        const timer = setTimeout(() => {
          fn();
          if (!room.people.size) { clearInterval(heartbeat); this.room = null; }
        }, ms);
        return {clear:() => clearTimeout(timer)};
      },
    };
    if (this.env.CATALOG_ORIGIN) room.loadNext = (count, game, selectedId) => fetchNextGame(this.env.CATALOG_ORIGIN, count, game, selectedId, (url, options) => this.env.CATALOG.fetch(url, options));
    room.onCreate();
    this.room = room;
    return room;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const id = url.pathname.split("/").at(-1);
    if (url.pathname.startsWith("/upload/")) {
      if (!this.room) return Response.json({error:"Party not found."},{status:404});
      const input = await readUpload(request);
      if (input.error) return Response.json({error:input.error},{status:input.status});
      const room = this.room;
      if (!room) return Response.json({error:"Party not found."},{status:404});
      const {status,...result} = room.publishGame({expectedSession:room.session,...input.choice});
      return Response.json(result,{status});
    }
    const creating = url.pathname.startsWith("/create/");
    if (creating && this.room) return new Response("Room exists",{status:409});
    const room = this.room ?? this.startRoom(id);
    if (room.people.size >= room.maxClients) return new Response("Party full",{status:409});
    const [browser, socket] = Object.values(new WebSocketPair());
    const sessionId = crypto.randomUUID();
    const client = {sessionId, send(type, value) {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify([type,value]));
    }};
    const leave = () => {
      if (room.sockets.delete(sessionId)) room.onLeave(client);
    };
    socket.accept();
    room.sockets.set(sessionId,client);
    socket.addEventListener("close",leave);
    socket.addEventListener("error",leave);
    socket.addEventListener("message",({data}) => {
      if (!room.sockets.has(sessionId)) return;
      if (typeof data !== "string" || encoder.encode(data).length > maxPayload) {
        socket.close(1009,"Invalid message size"); return;
      }
      let packet;
      try { packet = JSON.parse(data); } catch { socket.close(1007,"Invalid JSON"); return; }
      if (Array.isArray(packet)) room.handlers.get(packet[0])?.(client,packet[1]);
    });
    client.send("joined",{sessionId,roomId:id});
    room.onJoin(client,{name:url.searchParams.get("name")});
    return new Response(null,{status:101,webSocket:browser});
  }
}

export default {
  async fetch(request,env,ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/" || /^\/party\/[a-f0-9]{8}\/?$/i.test(url.pathname)) {
      return env.ASSETS.fetch(new URL("/index.html",url));
    }
    const socket = /^\/live\/(new|[a-f0-9]{8})$/i.exec(url.pathname);
    const upload = /^\/api\/parties\/([a-f0-9]{8})\/games$/i.exec(url.pathname);
    if (!socket && !upload) return env.ASSETS.fetch(request);
    if (socket && request.headers.get("upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket required",{status:426});
    if (upload && request.method !== "POST") return new Response("POST required",{status:405});
    const creating = socket?.[1] === "new";
    do {
      const id = creating ? crypto.randomUUID().slice(0,8).toUpperCase() : (socket || upload)[1].toUpperCase();
      url.pathname = "/" + (upload ? "upload" : creating ? "create" : "join") + "/" + id;
      const response = await ctx.exports.PartyObject.getByName(id).fetch(new Request(url,request));
      if (!creating || response.status !== 409) return response;
    } while (true);
  },
};
