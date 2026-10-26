import "server-only";

/**
 * Accept only requests made by LearnHub's own page in a browser on this computer.
 * Routes that execute code must call this: it blocks other websites (cross-site requests) and requests
 * that arrive through a non-loopback host name. `npm start` also binds the server to 127.0.0.1.
 */
export function isLocalRequest(req: Request): boolean {
  // `npm start -- --lan` opens LearnHub to the network. Headers can be forged by any device there, so in that
  // mode routes that run code on this computer stay off entirely; browser runtimes are unaffected.
  if (process.env.LEARNHUB_LAN === "1") return false;
  const host = (req.headers.get("host") ?? "").toLowerCase();
  const hostname = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return false;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host.toLowerCase() !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}
