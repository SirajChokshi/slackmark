import { runConformance } from "./fixture.mjs";

const result = await runConformance();
globalThis.console?.log(JSON.stringify(result));
