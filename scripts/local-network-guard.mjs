import net from "node:net";

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof options === "object" ? options.host : args[1];
  if (host && !["127.0.0.1", "::1", "localhost"].includes(host)) {
    throw new Error("Synthetic tests may only use loopback sockets");
  }
  return connect.apply(this, args);
};

const fetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input.url ?? input);
  if (url.href === "https://api.resend.com/emails" && init?.method === "POST") {
    return fetch("http://127.0.0.1:4481/fixture/email", init);
  }
  if (!["127.0.0.1", "::1"].includes(url.hostname)) {
    return Promise.reject(new Error("Synthetic tests may only fetch from loopback"));
  }
  return fetch(input, { ...init, redirect: "error" });
};
