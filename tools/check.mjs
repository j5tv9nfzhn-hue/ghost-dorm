import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".wrangler") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (full.endsWith(".js") || full.endsWith(".mjs")) out.push(full);
  }
  return out;
}

const files = walk(".").filter((f) => !f.includes("node_modules"));
let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (err) {
    failed += 1;
    console.error(`语法错误 ${file}\n${err.stderr?.toString() || err.message}`);
  }
}
console.log(`语法检查：${files.length - failed}/${files.length} 通过`);

execFileSync(process.execPath, ["tools/sim.mjs"], { stdio: "inherit" });
execFileSync(process.execPath, ["tools/cloud-test.mjs"], { stdio: "inherit" });
process.exit(failed ? 1 : 0);
