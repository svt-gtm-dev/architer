#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distCliPath = path.resolve(__dirname, "..", "dist", "cli", "index.js");

if (!fs.existsSync(distCliPath)) {
  process.stderr.write(
    "Architer CLI is not built yet. Run \"npm run build\" first.\n"
  );
  process.exit(1);
}

const { runCli } = await import(pathToFileURL(distCliPath).href);
const exitCode = await runCli(process.argv.slice(2));
process.exit(exitCode);
