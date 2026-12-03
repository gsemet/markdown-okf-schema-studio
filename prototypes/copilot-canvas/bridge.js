(() => {
  const pending = [];
  let connected = false;
  let opened = false;
  let chain = Promise.resolve();
  const notice = (message) => {
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", () => notice(message), { once: true });
      return;
    }
    let banner = document.getElementById("canvas-host-notice");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "canvas-host-notice";
      banner.setAttribute("role", "alert");
      document.body.prepend(banner);
    }
    banner.textContent = message;
  };
  const send = (message) => {
    chain = chain.then(async () => {
      const response = await fetch("message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(message),
      });
      if (!response.ok) throw new Error(await response.text());
    }).catch((error) => notice(`Could not communicate with Studio: ${error.message}`));
  };
  const events = new EventSource("events");
  events.onopen = () => {
    if (opened) return location.reload();
    opened = true;
    connected = true;
    for (const message of pending.splice(0)) send(message);
  };
  events.onerror = () => {
    connected = false;
    notice("Connection to Studio lost. Reconnecting...");
  };
  events.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    if (event.kind === "reload") location.reload();
    if (event.kind === "notice") notice(event.message);
    if (event.kind === "message") window.dispatchEvent(new MessageEvent("message", { data: event.message }));
  };
  window.acquireVsCodeApi = () => ({
    postMessage(message) { if (connected) send(message); else pending.push(message); },
    getState() {
      const value = sessionStorage.getItem("studio-canvas-state");
      return value === null ? undefined : JSON.parse(value);
    },
    setState(state) { sessionStorage.setItem("studio-canvas-state", JSON.stringify(state)); },
  });
})();
