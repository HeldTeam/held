// Calls backend/src/names against the live names and prints the helpers.
//   bun run chain/ens/check-module.ts [name-to-check]       (PARENT_NAME defaults to parent.json)
import { listHelpers, readHelper, checkName } from "../../backend/src/names/index";
import { readParent } from "./lib";

const env = { PARENT_NAME: process.env.PARENT_NAME || readParent().parent, DEMO_MNEMONIC: process.env.DEMO_MNEMONIC ?? "" } as any;
console.log(`PARENT_NAME=${env.PARENT_NAME}`);
const t0 = Date.now();
const names = await listHelpers(env);
console.log(`listHelpers -> ${JSON.stringify(names)}  (${Date.now() - t0} ms)`);
for (const n of names) console.log(JSON.stringify(await readHelper(env, n), null, 2));
const t1 = Date.now();
await Promise.all(names.map((n) => readHelper(env, n)));
console.log(`second read (cached): ${Date.now() - t1} ms`);
const target = process.argv[2] ?? names[0];
if (target) {
  const { checks } = await checkName(env, target);
  console.log(`\ncheckName(${target})`);
  for (const c of checks) console.log(`  ${c.ok ? "PASS" : "FAIL"}  ${c.record.padEnd(44)} ${c.detail}`);
}
