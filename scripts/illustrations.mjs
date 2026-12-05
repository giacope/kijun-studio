// Original vector drawings for the studio: isometric massing, an exploded house, urban parcels, and statute sheets.
import fs from "node:fs";
fs.mkdirSync("public/drawings", { recursive: true });
const svg = (name, v, body) =>
  fs.writeFileSync(
    `public/drawings/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${v}">${body}</svg>`,
  );
const poly = (p, fill, stroke, w = 0.8) =>
  `<polygon points="${p.map((v) => v.join(",")).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`;
const line = (a, b, c, w = 0.65, d = "") =>
  `<path d="M${a} L${b}" fill="none" stroke="${c}" stroke-width="${w}" ${d ? `stroke-dasharray="${d}"` : ""}/>`;
const iso =
  (ox, oy, s = 1) =>
  (x, y, z = 0) => [
    +(ox + (x - y) * 0.89 * s).toFixed(2),
    +(oy + (x + y) * 0.435 * s - z * s).toFixed(2),
  ];
function block(P, x, y, z, w, d, h, colors, stroke, sw = 0.8) {
  const a = P(x, y, z + h),
    b = P(x + w, y, z + h),
    c = P(x + w, y + d, z + h),
    e = P(x, y + d, z + h);
  return (
    poly([b, P(x + w, y, z), P(x + w, y + d, z), c], colors[2], stroke, sw) +
    poly([e, c, P(x + w, y + d, z), P(x, y + d, z)], colors[1], stroke, sw) +
    poly([a, b, c, e], colors[0], stroke, sw)
  );
}
const grid = (color, step = 14) =>
  `<defs><pattern id="g" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path d="M${step} 0H0V${step}" fill="none" stroke="${color}" stroke-width=".5"/></pattern></defs><rect x="-1000" y="-1000" width="3000" height="3000" fill="url(#g)"/>`;
let p = iso(297, 28, 1.1),
  s = "";
const edge = "#7693bb",
  lights = ["#f2f7fb", "#e0eaf4", "#ccdcec"];
for (let i = -240; i < 340; i += 20) {
  s +=
    line(p(i, -140), p(i, 230), "#b6c9de", 0.45) +
    line(p(-180, i), p(215, i), "#b6c9de", 0.45);
}
function bld(x, y, w, d, h, levels = 3, roof = true) {
  let a = block(
    p,
    x - 3,
    y - 3,
    0,
    w + 6,
    d + 6,
    2,
    ["#e6eff8", "#dce7f2", "#cfdeee"],
    edge,
  );
  a += block(p, x, y, 2, w, d, h, lights, edge);
  for (let k = 0; k < levels; k++) {
    let z = 4 + k * (h / levels),
      hh = (h / levels) * 0.6;
    for (let t = 3; t < w - 3; t += 9) {
      let ww = Math.min(5, w - t - 2);
      a += poly(
        [
          p(x + t, y + d, z),
          p(x + t + ww, y + d, z),
          p(x + t + ww, y + d, z + hh),
          p(x + t, y + d, z + hh),
        ],
        "#bfd2e6",
        edge,
        0.5,
      );
    }
    for (let t = 3; t < d - 3; t += 8) {
      let ww = Math.min(4.5, d - t - 2);
      a += poly(
        [
          p(x + w, y + t, z),
          p(x + w, y + t + ww, z),
          p(x + w, y + t + ww, z + hh),
          p(x + w, y + t, z + hh),
        ],
        "#b2c8e0",
        edge,
        0.45,
      );
    }
    a +=
      line(
        p(x, y + d, z + hh + 1.4),
        p(x + w, y + d, z + hh + 1.4),
        edge,
        0.55,
      ) +
      line(
        p(x + w, y, z + hh + 1.4),
        p(x + w, y + d, z + hh + 1.4),
        edge,
        0.55,
      );
  }
  a += block(p, x - 1, y - 1, h + 2, w + 2, d + 2, 2.5, lights, edge);
  if (h<=25) {
    const top=h+4.5,ridge=top+9;
    a+=poly([p(x-2,y-2,top),p(x+w+2,y-2,top),p(x+w-4,y+d/2,ridge),p(x+4,y+d/2,ridge)],'#d5e3f1',edge);
    a+=poly([p(x-2,y+d+2,top),p(x+w+2,y+d+2,top),p(x+w-4,y+d/2,ridge),p(x+4,y+d/2,ridge)],'#dfeaf4',edge);
    a+=poly([p(x+w+2,y-2,top),p(x+w+2,y+d+2,top),p(x+w-4,y+d/2,ridge)],'#c3d5e9',edge);
    for (let t=6;t<w-4;t+=4) a+=line(p(x+t,y+d+2,top),p(x+t,y+d/2,ridge),'#a9bfd7',.45);
  } else if (roof)
    a += block(
      p,
      x + w * 0.3,
      y + d * 0.25,
      h + 4.5,
      w * 0.4,
      d * 0.42,
      4,
      lights,
      edge,
    );
  return a;
}
const buildings = [
  [-60, 10, 37, 30, 22, 2],
  [-15, -20, 62, 39, 42, 4],
  [64, -14, 30, 48, 76, 7],
  [111, 0, 45, 31, 38, 3],
  [-64, 66, 36, 27, 18, 2],
  [-15, 49, 44, 46, 49, 4],
  [47, 53, 29, 44, 32, 3],
  [96, 52, 51, 35, 58, 5],
  [10, 116, 42, 30, 24, 2],
  [71, 109, 67, 37, 21, 2],
  [161, 33, 35, 40, 30, 3],
  [163, 97, 42, 41, 40, 4],
  [208, 16, 33, 36, 57, 5],
];
buildings.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
for (const args of buildings) s += bld(...args);
svg("district", "85 -42 610 233", '<g transform="scale(1.3 .92)">'+s+'</g>');
p = iso(170, 69, .87);
const blue = "#b9d8ff";
s = '<rect width="340" height="154" fill="#295ea8"/>' + grid("#83a7d3", 13);
const blueFaces = ["#7298c9", "#507db6", "#3d6fae"];
s += block(p, -43, -30, 0, 85, 58, 3, blueFaces, blue);
s += block(p, -39, 23, 3, 77, 3, 19, blueFaces, blue);
s += block(p, -38, -27, 3, 3, 50, 19, blueFaces, blue);
s += block(p, 4, -26, 3, 2, 50, 18, blueFaces, blue);
s += block(p, 6, -1, 3, 33, 2, 18, blueFaces, blue);
for (const x of [-36, -15, 5, 30])
  s += block(p, x, 22, 3, 2.5, 2.5, 20, blueFaces, blue);
s += block(
  p,
  -43,
  -30,
  41,
  85,
  58,
  2.2,
  ["#94b4dc", "#779bc8", "#7599c3"],
  blue,
);
for (const x of [-38, -16, 8, 32])
  for (const y of [-24, 23])
    s += block(p, x, y, 43, 2.8, 2.8, 10, blueFaces, blue);
s += block(p, -39, -26, 43, 76, 2.6, 11, blueFaces, blue);
s += block(p, -39, -25, 43, 2.5, 48, 11, blueFaces, blue);
s += block(p, 3, -25, 43, 2.5, 48, 9, blueFaces, blue);
for (let x = -38; x <= 38; x += 9) s += line(p(x, 25, 44), p(x, 25, 53), blue);
s += line(p(-38, 25, 53), p(37, 25, 53), blue);
for (const x of [-43, 42])
  for (const y of [-30, 28])
    s += line(p(x, y, 4), p(x, y, 70), "#c5d9f1", 0.65, "2 3");
s += block(p, -43, -30, 66, 85, 58, 2, ["#7c9fcf", "#547eb5", "#618abc"], blue);
for (let x = -39; x < 42; x += 9)
  s += line(p(x, -28, 68), p(x, 26, 68), "#abc7e6", 0.65);
s = `<g transform="translate(0 35)">${s.slice(s.indexOf("</defs>") + 7).replace(/^<rect[^>]+\/>/, "")}</g>`;
svg(
  "building",
  "0 0 340 154",
  '<rect width="340" height="154" fill="#3067ae"/>' + grid("#6994c4", 13) + s,
);
s = '<rect width="340" height="154" fill="#e9ecdc"/>';
s += '<g transform="rotate(-23 172 78)">';
const colors = [
  "#c4d4b6",
  "#e1dfbe",
  "#cdd7bf",
  "#e2decf",
  "#b9ccb2",
  "#cfdbc5",
];
for (let y = -95, j = 0; y < 270; y += 33, j++)
  for (let x = -100, i = 0; x < 480; x += 45, i++) {
    const dx = j % 2 ? 9 : 0;
    s += `<rect x="${x + dx}" y="${y}" width="41" height="29" fill="${colors[(i * 5 + j * 3) % 6]}" stroke="#97ab98" stroke-width=".85"/>`;
    for (let k = 0; k < 4; k++) {
      const v = x + dx + 3 + k * 9;
      s += `<path d="M${v} ${y + 1}v27" stroke="#a8b6a2" stroke-width=".6"/><rect x="${v + 1}" y="${y + 4 + (k % 2) * 3}" width="5.8" height="${12 + (k % 3) * 3}" fill="#a9bca5" opacity=".62"/>`;
    }
  }
s +=
  '<path d="M-30 133 Q70 93 125 103T250 81T381 49" fill="none" stroke="#8eaaab" stroke-width="16"/><path d="M-30 133 Q70 93 125 103T250 81T381 49" fill="none" stroke="#b9d3d6" stroke-width="12"/><path d="M-50 29L393 34 M122 -63L145 272" fill="none" stroke="#b8b9a9" stroke-width="8"/><path d="M-50 29L393 34 M122 -63L145 272" fill="none" stroke="#f6f3e6" stroke-width="5"/><path d="M143 39h42v29h-42z" fill="#94ad86" stroke="#678d6c" stroke-width="1.8"/></g><path d="M183 47c-6.2 0-11 4.8-11 11 0 8 11 19 11 19s11-11 11-19c0-6.2-4.8-11-11-11z" fill="#426b58" stroke="#f1f5e9" stroke-width="2"/><circle cx="183" cy="58" r="3.4" fill="white"/>';
svg("zoning", "0 0 340 154", s);
p = iso(169, 83, 1.08);
s = '<rect width="340" height="154" fill="#eee6d8"/>' + grid("#cfbfaa", 14);
const paper = ["#faf5e9", "#eadcc3", "#dfcfb6"];
for (let i = 0; i < 4; i++)
  s += block(
    p,
    -39 + i * 1.5,
    -31 - i * 1.5,
    i * 3,
    81,
    66,
    2.5,
    paper,
    "#a39680",
  );
s += block(p, -37, -28, 18, 81, 66, 1.2, paper, "#978975");
for (let r = 0; r < 10; r++) {
  s += line(
    p(-31, -21 + r * 5, 19.4),
    p(r === 0 ? -6 : r === 8 ? -15 : 1, -21 + r * 5, 19.4),
    "#a29580",
    r === 0 ? 2.2 : 0.8,
  );
  s += line(
    p(7, -21 + r * 5, 19.4),
    p(r % 3 === 1 ? 26 : 36, -21 + r * 5, 19.4),
    "#ada18e",
    0.9,
  );
}
s += poly(
  [p(7, -20, 19.5), p(34, -20, 19.5), p(34, -11, 19.5), p(7, -11, 19.5)],
  "#d4bb91",
  "#a39680",
  0.5,
);
s += poly(
  [
    p(21, 25, 19.5),
    p(28, 25, 19.5),
    p(28, 44, 19.5),
    p(24, 40, 19.5),
    p(21, 44, 19.5),
  ],
  "#b59c73",
  "#a39680",
  0.5,
);
svg("law", "0 0 340 154", s);
