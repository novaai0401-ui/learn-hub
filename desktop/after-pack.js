// Copies the bundled Next.js server into the packed app. It is not listed in extraResources because
// electron-builder's file filter drops node_modules folders and mishandles Turbopack's bracketed chunk
// names (e.g. "[turbopack]_runtime.js"); a plain recursive copy keeps every file.
const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const resources =
    context.electronPlatformName === "darwin"
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources")
      : path.join(context.appOutDir, "resources");
  const from = path.join(__dirname, "build", "server");
  const to = path.join(resources, "server");
  if (!fs.existsSync(path.join(from, "server.js"))) throw new Error(`missing ${from}; run desktop/scripts/prepare.mjs first`);
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
  console.log(`  • copied the LearnHub server into ${to}`);
};
