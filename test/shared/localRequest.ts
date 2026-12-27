/** What a request of a webview stays on this machine with: VS Code's own addresses and inline data. */
export function isLocalRequest(url: string): boolean {
  const { protocol, hostname } = new URL(url);
  return protocol === "vscode-webview:" || protocol === "data:" || protocol === "blob:"
    || (protocol === "https:" && hostname.endsWith(".vscode-resource.vscode-cdn.net"));
}
