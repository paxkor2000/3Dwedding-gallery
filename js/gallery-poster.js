// Wall-mounted "대자보" text sheets beside the entrance passage into ROOM 01.
// Plain ivory sheet only (no frame, molding or picture light). The text is painted on canvas at runtime,
// so admin edits show up as soon as the content is saved.
import * as THREE from 'three';

// Sheet size is about 1.25× the previous size (1.3×1.7 m), keeping the same aspect ratio.
export const POSTER_W = 1.6;   // sheet width (m)
export const POSTER_H = 2.1;   // sheet height (m)
export const POSTER_Y = 1.7;   // sheet centre height above the floor (m), at eye level

const CW = 975, CH = 1275;     // canvas resolution (same aspect as the sheet, 1.25× the previous 780×1020)
const SERIF = '"Noto Serif KR", "Nanum Myeongjo", serif';

// Split text into lines that fit maxW, honouring explicit line breaks. Korean has no spaces, so wrap per character.
function wrapLines(g, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    if (para === '') { out.push(''); continue; }
    let line = '';
    for (const ch of para) {
      const next = line + ch;
      if (line && g.measureText(next).width > maxW) { out.push(line); line = ch; }
      else line = next;
    }
    out.push(line);
  }
  return out;
}

// Shrink the font until the text fits maxH; if it still overflows at the smallest size, cut it with an ellipsis.
function fitText(g, text, maxW, maxH, startSize, minSize, weight, lineRatio) {
  for (let size = startSize; ; size -= 2) {
    g.font = `${weight} ${size}px ${SERIF}`;
    let lines = wrapLines(g, text, maxW);
    const lineH = size * lineRatio, maxLines = Math.max(1, Math.floor(maxH / lineH));
    if (lines.length <= maxLines || size <= minSize) {
      if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines);
        const last = lines.length - 1;
        lines[last] = lines[last].slice(0, -1) + '…';
      }
      return { size, lines, lineH };
    }
  }
}

// Paint the sheet: ivory paper with a soft edge tone, a small kicker, the title and the body. No drawn border.
export function paintPoster(data) {
  const canvas = document.createElement('canvas');
  canvas.width = CW; canvas.height = CH;
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, CW, CH);
  const vignette = g.createRadialGradient(CW / 2, CH / 2, CH * .35, CW / 2, CH / 2, CH * .8);
  vignette.addColorStop(0, 'rgba(255,255,255,0)'); vignette.addColorStop(1, 'rgba(120,120,120,.05)');
  g.fillStyle = vignette; g.fillRect(0, 0, CW, CH);

  const empty = !data || data.placeholder;
  const title = empty ? 'NOTICE' : (String(data.title || '').trim() || '대자보');
  const body = empty ? '내용을 준비하고 있어요' : String(data.body || '');
  const maxW = CW - 225;

  g.textAlign = 'center'; g.textBaseline = 'top';
  g.fillStyle = '#8a8a8a'; g.font = `600 22px ${SERIF}`;
  g.fillText('NOTICE', CW / 2, 120);

  const t = fitText(g, title, maxW, 250, 78, 45, 500, 1.3);
  g.fillStyle = '#2f2820'; g.font = `500 ${t.size}px ${SERIF}`;
  t.lines.forEach((line, i) => g.fillText(line, CW / 2, 188 + i * t.lineH));

  g.fillStyle = '#cfcfcf'; g.fillRect(CW / 2 - 75, 512, 150, 2);

  const b = fitText(g, body, maxW, CH - 162 - 575, 50, 25, 400, 1.8);
  g.fillStyle = '#4a4036'; g.font = `400 ${b.size}px ${SERIF}`;
  b.lines.forEach((line, i) => g.fillText(line, CW / 2, 575 + i * b.lineH));
  return canvas;
}

function textureFor(data) {
  const tex = new THREE.CanvasTexture(paintPoster(data));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// Build one sheet. The group origin is the sheet centre and the sheet faces +Z locally;
// the caller rotates it so it faces the walkway. A faint glow plane is kept for the near-focus highlight.
export function createPosterBoard(M, data) {
  const group = new THREE.Group();
  const texture = textureFor(data);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(POSTER_W, POSTER_H), new THREE.MeshStandardMaterial({ map: texture, roughness: .92, metalness: 0 }));
  sheet.castShadow = false; sheet.receiveShadow = true; group.add(sheet);
  const highlight = new THREE.Mesh(new THREE.PlaneGeometry(POSTER_W + .16, POSTER_H + .16), new THREE.MeshBasicMaterial({ color: '#ffe3ad', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  highlight.position.z = -.005; group.add(highlight);
  return { group, image: sheet, highlight };
}

// Replace the painted text of an existing sheet (used after edits and after the display font loads).
export function setPosterText(item, data) {
  const material = item.image.material;
  material.map?.dispose();
  material.map = textureFor(data);
  material.needsUpdate = true;
  item.data = data;
}
