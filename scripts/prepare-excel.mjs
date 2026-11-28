import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const destination = new URL("../public/vendor/", import.meta.url);
await mkdir(destination, { recursive: true });
await copyFile(require.resolve("xlsx/dist/xlsx.full.min.js"), new URL("xlsx-0.20.3.min.js", destination));
