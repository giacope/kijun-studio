import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import net from "node:net";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { once } from "node:events";

// A loopback-only SMTP mailbox exercises real mail delivery without emailing anyone.
test("municipal sign-in, access boundaries, cited law search and address screening", async (t) => {
  const mail = [];
  const smtp = net.createServer((socket) => {
    socket.write("220 localhost ESMTP\r\n");
    let body = null;
    readline.createInterface({ input: socket }).on("line", (line) => {
      if (body !== null) {
        if (line !== ".") {
          body.push(line);
          return;
        }
        mail.push(body.join("\r\n"));
        body = null;
      } else if (line === "DATA") {
        body = [];
        socket.write("354 Send message\r\n");
        return;
      } else if (line === "QUIT") {
        socket.end("221 Bye\r\n");
        return;
      }
      socket.write("250 OK\r\n");
    });
  });
  smtp.listen(0, "127.0.0.1");
  await once(smtp, "listening");
  t.after(() => smtp.close());
  const probe = net.createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const origin = `http://127.0.0.1:${port}`;
  await fs.mkdir("runtime", { recursive: true });
  const dir = await fs.mkdtemp("runtime/test-");
  const child = spawn(process.execPath, ["server/index.mjs"], {
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      DEMO_MODE: "1",
      PORT: String(port),
      DATA_DIR: dir,
      SMTP_URL: `smtp://127.0.0.1:${smtp.address().port}`,
      MAIL_FROM: "studio@example.test",
      CITY_OWNER: "owner@example.test",
      PUBLIC_URL: origin,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(async () => {
    if (child.exitCode === null) {
      const gone = once(child, "exit");
      child.kill();
      await gone;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });
  for (let i = 0; i < 150; i++) {
    if (
      await fetch(origin + "/api/session").then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const api = (path, body, cookie) =>
    fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const cookie = (r) => r.headers.get("set-cookie")?.split(";")[0];
  assert.equal((await api("turn", { prompt: "IFC" })).status, 401);
  assert.equal(
    (await api("auth/email", { email: "nobody@example.test" })).status,
    200,
  );
  assert.equal(mail.length, 0);
  assert.equal(
    (await api("auth/email", { email: "owner@example.test" })).status,
    200,
  );
  assert.equal(mail.length, 1);
  const raw = mail[0].split("\r\n\r\n").slice(1).join("\r\n\r\n");
  const text = /Content-Transfer-Encoding: base64/i.test(mail[0])
    ? Buffer.from(raw, "base64").toString()
    : raw.replace(/=\r\n/g, "");
  const token = text.match(/auth\/confirm#([a-f0-9]{64})/)?.[1];
  assert.ok(token, "delivered a magic link");
  const signed = await api("auth/confirm", { token });
  const owner = cookie(signed);
  assert.equal((await signed.json()).role, "owner");
  assert.equal((await api("auth/confirm", { token })).status, 401);
  const other = cookie(await api("auth/demo", { role: "member" }));
  assert.equal(
    (await api("resources", { title: "条例", text: "審査資料" }, other)).status,
    403,
  );
  const { id } = await (
    await api(
      "resources",
      {
        title: "市条例",
        text: "第一条　目的。\n第二条　図面を用いる。\n２　敷地の境界について職員が確認する。",
      },
      owner,
    )
  ).json();
  const query =
    "law/search_law?" + new URLSearchParams({ query: "敷地の境界" });
  assert.ok(
    (await (await api(query, null, owner)).json()).some(
      (r) => r.citation === id + ":2:2",
    ),
  );
  assert.ok(
    !(await (await api(query, null, other)).json()).some((r) =>
      r.citation.startsWith(id + ":"),
    ),
  );
  assert.equal(
    (await api("law/get_article?citation=" + id + ":2:2", null, other)).status,
    404,
  );
  const cite = "325CO0000000338:21";
  const act = await (await api("law/get_article?citation=" + cite)).json();
  assert.match(act.parts[0].body, /二・一メートル/);
  const validate = async (quote) =>
    (
      await (
        await api(
          "law/validate_citation?" +
            new URLSearchParams({ citation: cite, quote }),
        )
      ).json()
    ).valid;
  assert.equal(await validate("二・一メートル"), true);
  assert.equal(await validate("三・九メートル"), false);
  const zoning = async (q) =>
    (await api("zoning?" + new URLSearchParams({ q }))).json();
  const hall = await zoning("鎌倉市御成町18-10"),
    shops = await zoning("鎌倉市小町1丁目1番");
  assert.equal(hall.zone.A29_006, 60);
  assert.equal(shops.zone.A29_007, 400);
  assert.match(shops.uses, /^（ぬ）商業地域/);
  assert.ok(!shops.uses.includes("（る）準工業地域内"));
  assert.equal((await zoning("鎌倉市長谷3丁目11-2")).zone, null);
});
