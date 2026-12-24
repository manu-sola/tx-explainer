// CLI:  npm run preview -- <file.json | -> [from] [network]
import { readFileSync } from "node:fs";
import { previewRequest } from "../src/lib/service.ts";
const [file, from, network] = process.argv.slice(2);
if (!file) { console.error("usage: npm run preview -- <file.json | -> [from] [network]"); process.exit(1); }
try {
  console.log(JSON.stringify(await previewRequest({ request: readFileSync(file === "-" ? 0 : file, "utf8"), from, network }), null, 2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
