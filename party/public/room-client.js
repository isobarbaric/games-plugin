// On localhost Express serves the Colyseus SDK at this path.
class CloudPartyClient {
  constructor(origin) { this.origin = origin; }
  create(_type, options) { return this.connect("new", options); }
  joinById(id, options) { return this.connect(id, options); }
  connect(id, {name}) {
    const url = new URL("/live/" + encodeURIComponent(id), this.origin);
    url.searchParams.set("name", name);
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const listeners = new Map();
      let onLeave;
      socket.onerror = () => reject(Error("Could not connect to party"));
      socket.onclose = () => { reject(Error("Party closed")); onLeave?.(); };
      socket.onmessage = ({data}) => {
        const [type, value] = JSON.parse(data);
        if (type === "joined") {
          resolve({
            ...value,
            onLeave(callback) { onLeave = callback; },
            onMessage(type, callback) { listeners.set(type, callback); },
            send(type, value) { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify([type, value])); },
          });
        } else listeners.get(type)?.(value);
      };
    });
  }
}
globalThis.CloudPartyClient = CloudPartyClient;
