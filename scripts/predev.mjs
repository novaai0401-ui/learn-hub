// Runs before `npm run dev`. Clears the Turbopack dev cache so a restart never serves stale
// client code, but refuses to run while another dev server is up: deleting the cache under a
// running server corrupts it, and two servers on one project fight over the same folder.
import { rmSync } from "node:fs";
import net from "node:net";

const port = Number(process.env.PORT ?? 3000);

const inUse = await new Promise((resolve) => {
  const socket = net.connect({ port, host: "localhost" });
  socket.once("connect", () => {
    socket.destroy();
    resolve(true);
  });
  socket.once("error", () => resolve(false));
});

if (inUse) {
  console.error(
    `\nA server is already running on http://localhost:${port}.\n` +
      "Use that one, or stop it first (Ctrl+C in the terminal that started it), then run npm run dev again.\n",
  );
  process.exit(1);
}

rmSync(".next/dev", { recursive: true, force: true });
