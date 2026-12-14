import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".wrangler" || name === ".git") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (full.endsWith(".js") || full.endsWith(".mjs")) out.push(full);
  }
  return out;
}

const files = walk(".");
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

for (const script of ["tools/sim.mjs", "tools/skill-test.mjs", "tools/cloud-test.mjs", "tools/render-smoke.mjs"]) {
  try {
    execFileSync(process.execPath, [script], { stdio: "inherit" });
  } catch {
    failed += 1;
    console.error(`${script} 失败`);
  }
}

process.exit(failed ? 1 : 0);
