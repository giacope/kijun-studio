import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import readline from "node:readline";
import crypto from "node:crypto";
import IFC from "web-ifc";
import { readElements } from "../packages/checks/ifc.mjs";
import { lookup, addresses } from "./zones.mjs";
import { ACT, ORDER, lawTools } from "./law.mjs";
const tpl = (n) =>
  fs.readFileSync(new URL("../template/" + n, import.meta.url), "utf8");
const api = new IFC.IfcAPI();
await api.Init();
const model = api.OpenModel(
  fs.readFileSync(new URL("../public/fixtures/house-01.ifc", import.meta.url)),
);
const elements = await readElements(api, model, IFC);
api.CloseModel(model);
export const citationSets = {
  building: [ORDER + ":21", ACT + ":28", ORDER + ":19", ORDER + ":20"],
  stairs: [
    ORDER + ":21",
    ACT + ":28",
    ORDER + ":19",
    ORDER + ":20",
    ORDER + ":23",
  ],
  zoning: [ACT + ":48", ACT + ":table2", ACT + ":53", ACT + ":52"],
};
export const titles = {
  building: "居室の天井高さ・採光チェック",
  stairs: "居室・階段の寸法チェック",
  zoning: "用途地域・建築制限の確認",
  law: "法令リサーチ",
};
export function template(kind) {
  const name = kind === "zoning" ? "zoning" : "building";
  let code = tpl(name + ".ts"),
    tests = tpl(name + ".test.ts");
  if (kind === "stairs") {
    code =
      code
        .replace("return rows;", "return [...rows,...stairs({elements})];")
        .replace(
          "export function run",
          'citations.push("325CO0000000338:23");\nexport function run',
        ) +
      "\n" +
      tpl("stairs.ts").split("\n").slice(1).join("\n");
    tests +=
      "\nassert.equal(rows.find(r=>r.rule==='蹴上げ')?.status,'pass');\nconst unsafe=structuredClone(input) as Parameters<typeof run>[0]; unsafe.elements.find(e=>e.type==='stair')!.props.RiserM=.24; assert.equal(run(unsafe).find(r=>r.rule==='蹴上げ')?.status,'fail');\n";
  }
  return {
    "app.ts": code,
    "check.test.ts": tests,
    "fixture.json": JSON.stringify(
      name === "building"
        ? { elements }
        : { elements: [], zone: lookup(addresses[0].point)[0] },
      null,
      2,
    ),
  };
}
export function saveRepo(dir, files, message) {
  fs.mkdirSync(dir, { recursive: true });
  const git = (args) =>
    execFileSync(
      "git",
      [
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "user.name=Kijun Studio",
        "-c",
        "user.email=studio@localhost",
        ...args,
      ],
      {
        cwd: dir,
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_CONFIG_NOSYSTEM: "1",
          LANG: "C.UTF-8",
        },
      },
    ).trim();
  if (!fs.existsSync(path.join(dir, ".git"))) git(["init", "-q"]);
  for (const n of ["app.ts", "check.test.ts", "fixture.json"])
    if (typeof files[n] === "string")
      fs.writeFileSync(path.join(dir, n), files[n]);
  git(["add", "--all"]);
  git(["commit", "--allow-empty", "-qm", message.slice(0, 140)]);
  return git(["rev-parse", "HEAD"]);
}
export async function sandbox(input, activity, law) {
  const name = "kijun-" + crypto.randomUUID();
  const agent = input.mode === "agent";
  const sudo = process.env.STUDIO_SUDO_DOCKER === "1";
  const bin = sudo ? "sudo" : "docker",
    prefix = sudo ? ["-n", "docker"] : [];
  const args = [
    ...prefix,
    "run",
    "--rm",
    "-i",
    "--name",
    name,
    "--init",
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--pids-limit=128",
    "--memory=1200m",
    "--cpus=2",
    "--tmpfs",
    "/tmp:rw,nosuid,size=96m",
    "--tmpfs",
    "/project:rw,uid=1000,gid=1000,size=64m",
    "--tmpfs",
    "/home/node:rw,uid=1000,gid=1000,size=64m",
    "--network",
    "none",
    "kijun-worker:local",
  ];
  return new Promise((resolve, reject) => {
    let result,
      err = "",
      failure;
    const child = spawn(bin, args, {
      stdio: "pipe",
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
      },
    });
    const timer = setTimeout(
      () => {
        spawn(bin, [...prefix, "rm", "-f", name], { stdio: "ignore" });
        failure = "実行時間の上限に達しました";
      },
      agent ? 300000 : 90000,
    );
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.stdin.on("error", () => {});
    child.stdin.write(
      JSON.stringify({
        ...input,
        model: process.env.STUDIO_MODEL || undefined,
      }) + "\n",
    );
    if (!agent) child.stdin.end();
    child.stderr.on("data", (b) => {
      err = (err + b).slice(-2000);
    });
    const lines = readline.createInterface({ input: child.stdout });
    let requests = 0;
    lines.on("line", async (s) => {
      try {
        const v = JSON.parse(s);
        if (v.op === "result") result = v;
        else if (v.op === "error") failure = v.text;
        else if (v.op === "activity") activity(v.text);
        else if (v.op === "model" && agent) {
          let data = { status: 403, body: "Model request denied" };
          if (
            ++requests <= 40 &&
            ["/v1/messages", "/v1/messages/count_tokens"].includes(v.path) &&
            typeof v.body === "string" &&
            v.body.length < 4000000
          ) {
            try {
              const response = await fetch(
                "https://api.anthropic.com" + v.path + "?beta=true",
                {
                  method: "POST",
                  redirect: "error",
                  signal: AbortSignal.timeout(120000),
                  body: v.body,
                  headers: {
                    "content-type": "application/json",
                    "anthropic-version": "2023-06-01",
                    "x-api-key": process.env.ANTHROPIC_API_KEY,
                    ...(v.beta
                      ? { "anthropic-beta": String(v.beta).slice(0, 2000) }
                      : {}),
                  },
                },
              );
              data = {
                status: response.status,
                type: response.headers.get("content-type"),
                body: await response.text(),
              };
            } catch {
              data = { status: 502, body: "Model service unavailable" };
            }
          }
          child.stdin.write(JSON.stringify({ id: v.id, data }) + "\n");
        } else if (v.op === "law" && agent && lawTools.includes(v.name)) {
          activity(
            `${v.name} · ${v.args.query || v.args.citation || v.args.law || ""}`,
          );
          const data = law(v.name, v.args);
          child.stdin.write(JSON.stringify({ id: v.id, data }) + "\n");
        }
      } catch {}
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code || !result || failure)
        reject(Error(failure || err || "コンテナの起動に失敗しました"));
      else resolve(result);
    });
  });
}
