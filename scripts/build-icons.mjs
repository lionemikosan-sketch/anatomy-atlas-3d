// ホーム画面アイコン・ファビコンを作る
// 元画像: assets/icon-render.png（アプリ自身の3Dモデルを背面から描画。半身は筋・半身は骨格）
// 出力: public/icons/*.png
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT } from './lib-geom.mjs';

const OUT = path.join(ROOT, 'public/icons');
fs.mkdirSync(OUT, { recursive: true });
const art = `data:image/png;base64,${fs.readFileSync(path.join(ROOT, 'assets/icon-render.png')).toString('base64')}`;

// scale: 絵の大きさ（maskable は中央80%の安全域に収める）
function svg({ scale = 1.0, dy = 0.04, round = 0 }) {
  const S = 1024, w = S * scale, x = (S - w) / 2, y = (S - w) / 2 + S * dy;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#26323f"/>
      <stop offset="1" stop-color="#0d1218"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.3" r="0.55">
      <stop offset="0" stop-color="#5d7287" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#5d7287" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.72" stop-color="#0d1218" stop-opacity="0"/>
      <stop offset="1" stop-color="#0d1218" stop-opacity="0.85"/>
    </linearGradient>
    <clipPath id="clip"><rect width="${S}" height="${S}" rx="${round}"/></clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="${S}" height="${S}" fill="url(#bg)"/>
    <rect width="${S}" height="${S}" fill="url(#glow)"/>
    <image xlink:href="${art}" x="${x}" y="${y}" width="${w}" height="${w}"/>
    <rect width="${S}" height="${S}" fill="url(#fade)"/>
  </g>
</svg>`;
}
const render = (s, size, file) => {
  const png = new Resvg(s, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.writeFileSync(path.join(OUT, file), png);
  console.log(file, size, png.length);
};
const full = svg({ scale: 1.0 });
render(full, 512, 'icon-512.png');
render(full, 192, 'icon-192.png');
render(full, 180, 'apple-touch-icon.png'); // iOS は角を自動で丸める
render(svg({ scale: 0.86, dy: 0.05 }), 512, 'icon-maskable-512.png'); // Android の丸・角丸マスク用（安全域内）
render(svg({ scale: 1.0, round: 220 }), 64, 'favicon-64.png');
render(svg({ scale: 1.0, round: 220 }), 32, 'favicon-32.png');
fs.writeFileSync(path.join(ROOT, 'assets/icon.svg'), full.replace(/data:image\/png;base64,[^"]+/, 'icon-render.png'));
