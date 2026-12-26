/**
 * Records every connection this Node thread opens: TCP and TLS (`http`, `https`, `fetch` and
 * `WebSocket` go through `net.Socket.prototype.connect`) and UDP datagrams. For the walks of "no
 * data leaves the machine" (the bench walk and the walk in VS Code). Pipes of child processes are
 * not connections.
 */
import * as dgram from "node:dgram";
import * as net from "node:net";

/** Where a connection went, as `host:port` or a socket path, with the stack that opened it. */
export interface Connection {
  readonly target: string;
  readonly stack: string;
}

export interface ConnectionRecorder {
  readonly connections: Connection[];
  stop(): void;
}

/** The target a call of `Socket.prototype.connect` names. */
function targetOf(args: readonly unknown[]): string {
  // `net.createConnection` hands its arguments over as one array.
  const [first, second] = (Array.isArray(args[0]) ? args[0] : args) as unknown[];
  if (typeof first === "object" && first !== null) {
    const { host, port, path } = first as { host?: string; port?: number; path?: string };
    return path ?? `${host ?? "localhost"}:${port}`;
  }
  if (typeof first === "number") return `${typeof second === "string" ? second : "localhost"}:${first}`;
  return String(first);
}

/** The stack of the caller, deep enough to reach the code that asked for a connection. */
export function deepStack(): string {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 100;
  const stack = new Error().stack ?? "";
  Error.stackTraceLimit = limit;
  return stack;
}

/**
 * Starts recording; `stop` puts the functions back. `onConnection` is called while the connection
 * is being opened.
 */
export function recordConnections(onConnection?: (connection: Connection) => void): ConnectionRecorder {
  const connections: Connection[] = [];
  const note = (target: string): void => {
    const connection = { target, stack: deepStack() };
    connections.push(connection);
    onConnection?.(connection);
  };
  const socket = net.Socket.prototype as unknown as { connect: (...args: unknown[]) => unknown };
  const udp = dgram.Socket.prototype as unknown as { send: (...args: unknown[]) => unknown };
  const connect = socket.connect;
  const send = udp.send;
  socket.connect = function (this: unknown, ...args: unknown[]) {
    note(targetOf(args));
    return connect.apply(this, args);
  };
  udp.send = function (this: unknown, ...args: unknown[]) {
    note(`udp ${args.filter((value) => typeof value === "number" || typeof value === "string").join(" ")}`);
    return send.apply(this, args);
  };
  return {
    connections,
    stop: () => {
      socket.connect = connect;
      udp.send = send;
    },
  };
}
