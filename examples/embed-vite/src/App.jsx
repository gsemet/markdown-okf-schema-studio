import { createStudio } from "markdown-okf-schema-studio-embed";
import { useEffect, useRef, useState } from "react";

import { createFakeFiles, DOCUMENTS, textOf } from "./fakeFiles.js";

const MODES = ["default", "readwrite", "limited", "readonly"];

/** What the page's address says: the settings that the proof changes between runs. */
function readSettings() {
  const query = new URLSearchParams(window.location.search);
  const list = (name) => (query.get(name) ?? "").split(",").filter((entry) => entry !== "");
  return {
    delay: Number(query.get("delay") ?? 30),
    assets: query.get("assets") ?? undefined,
    httpFiles: list("httpFiles"),
    expired: list("expired"),
    hiddenComments: list("hiddenComments"),
  };
}

export function App() {
  const settings = useRef(readSettings());
  const log = useRef([]);
  const calls = useRef([]);
  const instances = useRef({ a: undefined, b: undefined });
  const texts = useRef({});
  const [document_, setDocument] = useState("full.md");
  const [mode, setMode] = useState("default");
  const [theme, setTheme] = useState("light");
  const [external, setExternal] = useState("");
  const [hidden, setHidden] = useState(settings.current.hiddenComments.join(","));
  const [lines, setLines] = useState([]);
  const [saved, setSaved] = useState("");

  const note = (entry) => {
    log.current.push(entry);
    setLines((previous) => [...previous.slice(-30), `${entry.kind} ${entry.summary ?? ""}`]);
  };

  // What the proof reads and sets: the log, the files' calls and the settings.
  useEffect(() => {
    window.__sample = {
      log: log.current,
      calls: calls.current,
      settings: settings.current,
      setDelay: (milliseconds) => { settings.current.delay = milliseconds; },
      instance: (name) => instances.current[name],
    };
    const container = window.document.getElementById("studio-a");
    const onKey = (event) => note({
      kind: "key",
      summary: `${event.ctrlKey ? "Ctrl+" : ""}${event.metaKey ? "Meta+" : ""}${event.key} trusted=${event.isTrusted}`,
      key: event.key, ctrl: event.ctrlKey, meta: event.metaKey, trusted: event.isTrusted,
    });
    container.addEventListener("keydown", onKey);
    return () => container.removeEventListener("keydown", onKey);
  }, []);

  const options = (name, containerName) => ({
    path: document_,
    text: texts.current[name] ?? textOf(document_),
    ...(mode === "default" ? {} : { mode }),
    theme,
    userName: "Reviewer",
    ...(settings.current.hiddenComments.length === 0 ? {} : { hiddenComments: settings.current.hiddenComments }),
    files: createFakeFiles(settings.current, calls.current),
    onChange: (text) => {
      texts.current[name] = text;
      if (name === "a") setSaved(text);
      note({ kind: "change", summary: `${containerName} ${text.length} characters`, instance: name, text });
    },
    onOpen: (target) => note({ kind: "open", summary: JSON.stringify(target), target }),
  });

  const create = async (name) => {
    texts.current[name] ??= textOf(document_);
    const container = window.document.getElementById(`studio-${name}`);
    instances.current[name] = await createStudio(container, options(name, `studio-${name}`));
    if (name === "a") { setSaved(texts.current.a); setExternal(texts.current.a); }
    note({ kind: "created", summary: name, instance: name });
  };

  const call = async (method, ...args) => {
    try {
      await instances.current.a?.[method](...args);
      note({ kind: "done", summary: method });
    } catch (error) {
      note({ kind: "rejected", summary: `${method}: ${String(error)}`, method });
    }
  };

  return (
    <>
      <header>
        <label>Document
          <select id="document" value={document_} onChange={(event) => { texts.current = {}; setDocument(event.target.value); }}>
            {DOCUMENTS.map((file) => <option key={file}>{file}</option>)}
          </select>
        </label>
        <label>Mode
          <select id="mode" value={mode} onChange={(event) => { setMode(event.target.value); if (event.target.value !== "default") void call("setMode", event.target.value); }}>
            {MODES.map((entry) => <option key={entry}>{entry}</option>)}
          </select>
        </label>
        <label>Theme
          <select id="theme" value={theme} onChange={(event) => { setTheme(event.target.value); void call("setTheme", event.target.value); }}>
            <option>light</option>
            <option>dark</option>
          </select>
        </label>
        <button id="create" onClick={() => void create("a")}>Create Studio</button>
        <button id="create-second" onClick={() => void create("b")}>Create a second Studio</button>
        <label>Hidden comments
          <input id="hidden-comments" value={hidden} onChange={(event) => setHidden(event.target.value)} />
        </label>
        <button id="set-hidden-comments" onClick={() => void call("setHiddenComments", hidden.split(",").filter((entry) => entry !== ""))}>Set hidden comments</button>
        <button id="refresh" onClick={() => void call("refresh")}>Refresh</button>
        <button id="dispose" onClick={() => void call("dispose")}>Dispose</button>
      </header>
      <main>
        <div id="studio-a" className="studio" />
        <div id="studio-b" className="studio" />
        <aside>
          <label>Text the application sets (external change)
            <textarea id="external" value={external} onChange={(event) => setExternal(event.target.value)} />
          </label>
          <button id="set-text" onClick={() => void call("setText", external)}>setText</button>
          <strong>Saved by the application</strong>
          <pre id="saved">{saved}</pre>
          <strong>onChange, onOpen and keys</strong>
          <ol id="log">{lines.map((line, index) => <li key={index}>{line}</li>)}</ol>
        </aside>
      </main>
    </>
  );
}
