import { spawnSync } from "node:child_process";
import {
  readFileSync,
  existsSync,
  writeFileSync,
  unlinkSync,
  mkdirSync,
} from "node:fs";
import { parseEnv } from "node:util";
import { randomUUID } from "node:crypto";
const vars = parseEnv(readFileSync(".dev.vars", "utf8"));
const secrets = {};
for (const name of [
  "AMAP_WEB_KEY",
  "AMAP_JS_KEY",
  "AMAP_SECURITY_CODE",
  "DEEPSEEK_API_KEY",
]) {
  if (!vars[name] || !/^[a-zA-Z0-9_.-]{12,180}$/.test(vars[name]))
    throw Error("请检查 " + name);
  secrets[name] = vars[name];
}
const run = (args, quiet = false) => {
  const r = spawnSync(process.execPath, args, {
    env: {
      ...process.env,
      NODE_OPTIONS: "--dns-result-order=ipv4first",
      WRANGLER_HIDE_BANNER: "true",
      WRANGLER_SEND_METRICS: "false",
      NO_COLOR: "1",
      CI: "true",
    },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  let msg = [r.stdout, r.stderr].join("\n");
  for (const val of Object.values(secrets)) msg = msg.replaceAll(val, "***");
  if (!quiet || r.status)
    console.log(
      msg
        .replace(/[\da-f]{32}/gi, "[id]")
        .replace(/[\w.\-]+@[\w.\-]+/g, "[account]"),
    );
  if (r.status !== 0) process.exitCode = 1;
  if (r.status !== 0) throw Error("命令失败 " + args[1]);
  return r.stdout;
};
const cf = (args, q) =>
  run(["node_modules/wrangler/bin/wrangler.js", ...args], q);
run(["node_modules/typescript/bin/tsc", "--noEmit"]);
run(["node_modules/vite/bin/vite.js", "build"], true);
const config = "wrangler.prod.jsonc";
if (!existsSync(config)) {
  const template = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  const name = "waypilot-" + randomUUID().slice(0, 7);
  const create = cf([
    "d1",
    "create",
    name,
    "--location",
    "apac",
    "--no-update-config",
  ]);
  const uuid = create.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  )?.[0];
  if (!uuid) throw Error("D1 已提交创建，请检查返回的数据库编号");
  template.name = "waypilot-ai-" + name.slice(-7);
  template.d1_databases = [
    { binding: "DB", database_name: name, database_id: uuid },
  ];
  writeFileSync(config, JSON.stringify(template, null, 2) + "\n", {
    flag: "wx",
  });
}
if (!process.argv.includes("--migrated"))
  cf(["d1", "migrations", "apply", "DB", "--remote", "--config", config]);
mkdirSync(".local", { recursive: true });
const tmp = ".local/" + randomUUID() + ".json";
try {
  writeFileSync(tmp, JSON.stringify(secrets), { flag: "wx", mode: 0o600 });
  const output = cf([
    "deploy",
    "--minify",
    "--config",
    config,
    "--secrets-file",
    tmp,
  ]);
  const url = output.match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
  if (url) writeFileSync(".local/url", url);
} finally {
  if (existsSync(tmp)) unlinkSync(tmp);
}
