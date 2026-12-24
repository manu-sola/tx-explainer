// CLI:  npm run explain -- <hash> [network] [perspective]
import { explainTx } from "../src/lib/service.ts";
const [hash, network, perspective] = process.argv.slice(2);
if (!hash) { console.error("usage: npm run explain -- <hash> [network] [perspective]"); process.exit(1); }
try {
  console.log(JSON.stringify(await explainTx({ hash, network, perspective }), null, 2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
