// Node runner for the card's maths tests:  node tests_js/run.mjs   (Node 22 or newer)
import { readFileSync } from "node:fs";
import { run } from "./ephemeris.test.js";

const reference = JSON.parse(readFileSync(new URL("./reference.json", import.meta.url), "utf8"));
const { failures, report } = run(reference);
console.log(report.join("\n"));
if (failures.length) {
  console.error(`\n${failures.length} FAILED\n` + failures.join("\n"));
  process.exit(1);
}
console.log(`\nall checks passed (reference from ${reference.source}, ${reference.generated})`);
