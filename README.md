# Kijun Studio · 建築審査スタジオ

**The AI software factory for local government.** Watch the 90-second demo:

[![Kijun Studio — 90-second demo](https://raw.githubusercontent.com/giacope/kijun-studio/main/docs/pitch-poster.jpg)](https://github.com/giacope/kijun-studio/blob/main/docs/kijun-pitch-90s.mp4)

[▶ Play the demo video (MP4, 89 s)](https://github.com/giacope/kijun-studio/blob/main/docs/kijun-pitch-90s.mp4)

A Japanese-first building-review workspace for Kamakura. A staff member describes a check, inspects the law and the model, verifies the executable version, then publishes it to colleagues. **Verification checks software behavior. It is not building approval.**

## Run the demo

On a machine with Docker Engine, Compose v2 and access to e-Gov:

```sh
docker compose up --build
```

Open port **3000** in a desktop browser with WebGL2. The first run builds the worker and web images, downloads the national XML archive and indexes it before accepting requests. Allow several minutes and multiple GB of disk. Look for `Studio ready` in the log. The `studio-data` volume keeps the SQLite databases, project repositories and verification images across restarts. The service binds to loopback by default. The web controller needs the Docker socket; run it on a dedicated host, not a shared production daemon. Workers never receive the socket.

1. Choose **ゲスト → デモアカウントで開始**. Each visitor gets a separate workspace with an owner and a colleague. Choose **居室の基準チェック**, then send the prefilled Japanese request.
2. Inspect the citations. In **ファイル**, download `house-01.ifc`; in **プレビュー**, use **IFCを読込** to open it. Select the bedroom ceiling result: **1.95 m**, below **2.10 m**. Its volume highlights. The study's daylight result needs review because its effective opening area is missing. Open a citation to read its full text and official source.
3. **検証 → 検証を実行** rebuilds in a fresh, networkless container, typechecks the sources, executes fixture assertions, runs Chromium against the app, validates its declared and displayed citations and stores a screenshot. **公開** becomes available only after success.
4. Click the profile at lower left and **同僚に切り替える**. Open the app in the gallery, post `階段も`, then **フォークして改善**. Ask `令第23条の階段チェックを追加して` and verify the fork. Switch back to the owner, open the original chat and choose **検証 → マージ**. The same `/apps/<id>` now serves the nine-check version. **復元** records a new version rather than erasing history.
5. Start another chat with **用途地域の確認**. City Hall (`鎌倉市御成町18-10`) returns 第二種住居地域 and designated 60% / 200%; `鎌倉市小町1丁目1番` returns 商業地域 and 80% / 400%. Expand the applicable Schedule II row to read the restrictions and exceptions. `鎌倉市長谷3丁目11-2` exercises the no-polygon case; the app does not guess.

## Builder and sign-in modes

- **Demo:** the standard builder uses the supplied room, stair and zoning programs. It reads the actual law index, compiles real TypeScript, runs the apps and verifies their output. It is deterministic, not a model. Demo users cannot spend a configured API key.
- **City workspace:** set `DEMO_MODE=0`, `CITY_OWNER`, comma-separated `CITY_MEMBERS`, `SMTP_URL`, `MAIL_FROM` and your HTTPS `PUBLIC_URL`. Put these in the service environment or an untracked `.env`. Email links expire in ten minutes, are single-use, and are sent only to allowlisted addresses. Terminate TLS in front of the service.
- **Claude:** set a dedicated `ANTHROPIC_API_KEY` and optionally `STUDIO_MODEL` on the controller. Signed-in city members then use the TypeScript Claude Agent SDK, its file/shell tools, and six in-process MCP law tools. Model requests pass through a Messages-API-only relay; the container has neither network access nor the provider key. Do not reuse developer CLI credentials. Text sent to the model, including retrieved city documents, is subject to your provider agreement; get the city's approval first.

## Data and scope

- **National law:** [e-Gov current bulk XML](https://laws.e-gov.go.jp/bulkdownload?file_section=1&only_xml_flag=true). `scripts/ingest.py` selects in-force revisions from the CSV, preserves law IDs, titles, numbers, revision dates, hierarchy and item text, and builds a paragraph-level SQLite FTS5 trigram index. It writes a replacement database atomically. The first full demo import contained 8,999 laws and 864,392 provisions; counts vary by release. An updated index requires a fresh archive and a server restart. `--force` reindexes the supplied archive, not a new download.
- **Research:** `search_law`, `get_article`, `get_law_toc`, `get_definitions`, `follow_references`, `validate_citation`. Reference links are candidates, not legal interpretations of 準用. A citation records an indexed revision; an optional quote must literally occur in the cited text. The owner can import text or text-bearing PDFs. Explicit article/paragraph numbers are preserved; unstructured text stays a reference document. Image-only scans require OCR before import. No assumption is made that every local ordinance or 告示 is present.
- **Zoning:** [MLIT National Land Numerical Information 用途地域](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-A29-v2_1.html), Kanagawa `A29-19_14`, filtered to Kamakura (147 polygons). The layer is **2019**, not today's parcel designation. The three fixture addresses use coordinates from the [GSI address search](https://msearch.gsi.go.jp/address-search/AddressSearch); other addresses require a live GSI lookup. Results represent a point, not a parcel. Frontage, road width, district plans, exceptions, permissions and intervening amendments require staff review.
- **Model:** the original IFC4 house and companion PDF are generated by `scripts/house.py` with IfcOpenShell and ReportLab. web-ifc extracts the actual spaces and stair flights. Only explicit, normalized `Kijun_Review` properties (metres and square metres) drive thresholds. The app does not infer habitable status, effective daylight area or special stair eligibility from shape alone. Unattested or absent inputs require review. PDF.js previews the first drawing page; the document importer reads all pages. DXF viewing is available from Files.

## Development

Use Node 24.2+ with `node:sqlite`, Python 3 with FTS5, Git and Docker. `npm ci`, `npm test`, and `npm run build` exercise the host, real local SMTP transport, authorization, source lookup and zoning. `docker compose build worker-image` installs the image used by builds and verification. Set `CHROME_PATH` to a Chromium executable for host-side verification. `DEMO_MODE=1 npm run dev` serves the React development client and API together. Local development without an existing `runtime/laws.db` imports only the two bundled building laws; `npm run laws -- --archive /path/to/current-egov.zip --force` builds the full index.

`@kijun/checks` defines the standard input, result table and IFC adapter. Projects export `run(input)` and `citations` from `app.ts`, with assertions in `check.test.ts`. Their versioned sources and fixture are stored together. The browser executes each bundle in an opaque sandboxed frame; React renders the table, MapLibre layer, IFC selection and citation sheet outside it. `@kijun/law` provides the same read-only tools to generated apps without giving the frame session credentials. Publishing pins a verified snapshot; a private edit does not change the gallery until published. Merging requires a verified fork of the current head.
