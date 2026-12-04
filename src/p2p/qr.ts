const SVG_NS = 'http://www.w3.org/2000/svg';

// Encodeur QR Code ISO/IEC 18004 (Versions 1–6, mode octet, ECC M / L) — 100 % autonome, zéro dépendance npm.
// [version, dataTotal, blocks, ecPerBlock, alignPos]
const VER_M: readonly [number, number, number, number, number][] = [
  [1, 16, 1, 10, 0],
  [2, 28, 1, 16, 18],
  [3, 44, 1, 26, 22],
  [4, 64, 2, 18, 26],
  [5, 86, 2, 24, 30],
  [6, 108, 4, 16, 34],
];
const VER_L6: readonly [number, number, number, number, number] = [6, 136, 2, 18, 34];

function gfMul(a: number, b: number): number {
  let r = 0;
  for (let i = 7; i >= 0; i--) r = (r << 1) ^ ((r >> 7) * 0x11d) ^ (((b >> i) & 1) * a);
  return r;
}

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = new Uint8Array(ecLen + 1);
  gen[ecLen] = 1;
  let root = 1;
  for (let i = 0; i < ecLen; i++) {
    for (let j = 0; j < ecLen; j++) gen[j] = gfMul(gen[j], root) ^ gen[j + 1];
    gen[ecLen] = gfMul(gen[ecLen], root);
    root = gfMul(root, 2);
  }
  const rem = new Uint8Array(ecLen);
  for (const byte of data) {
    const f = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], f);
  }
  return rem;
}

function formatBits(eccBits: number, mask: number): number {
  const data = (eccBits << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const raw = new TextEncoder().encode(text);
  const need = raw.length + 2; // 4 bits mode (0100) + 8 bits len + bytes + 4 bits terminator
  const found = VER_M.find(([, cap]) => cap >= need);
  const spec: readonly [number, number, number, number, number] = found ?? VER_L6;
  const eccBits = found ? 0b00 : 0b01; // M ou L
  const [ver, dataCap, blocks, ecLen, align] = spec;
  const size = 17 + 4 * ver;
  const payload = raw.subarray(0, Math.min(raw.length, dataCap - 2));

  // Flux de bits : mode octet (0100) + longueur (8 bits) + octets + terminateur + padding
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < dataCap * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);

  const dataBytes = new Uint8Array(dataCap);
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i + b];
    dataBytes[i >> 3] = v;
  }
  for (let i = bits.length >> 3, pad = 0; i < dataCap; i++, pad ^= 1) dataBytes[i] = pad ? 0x11 : 0xec;

  // Blocs + entrelacement Reed-Solomon
  const blkLen = dataCap / blocks;
  const dataBlks: Uint8Array[] = [];
  const ecBlks: Uint8Array[] = [];
  for (let b = 0; b < blocks; b++) {
    const slice = dataBytes.subarray(b * blkLen, (b + 1) * blkLen);
    dataBlks.push(slice);
    ecBlks.push(rsEncode(slice, ecLen));
  }
  const codewords: number[] = [];
  for (let i = 0; i < blkLen; i++) for (const blk of dataBlks) codewords.push(blk[i]);
  for (let i = 0; i < ecLen; i++) for (const ec of ecBlks) codewords.push(ec[i]);

  // Matrice & fonctions réservées
  const mod: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const fn: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const setFn = (x: number, y: number, v: boolean) => {
    if (x >= 0 && y >= 0 && x < size && y < size) { mod[y][x] = v; fn[y][x] = true; }
  };

  // Motifs de recherche (3 coins) + séparateurs
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        setFn(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
    }
  }
  // Motifs de synchronisation
  for (let i = 8; i < size - 8; i++) { setFn(i, 6, i % 2 === 0); setFn(6, i, i % 2 === 0); }
  // Motif d’alignement (v >= 2)
  if (align) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        setFn(align + dx, align + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }
  // Réserve les bits de format + module sombre (sans écraser les motifs de synchronisation en i=6)
  for (let i = 0; i <= 8; i++) if (i !== 6) { setFn(8, i, false); setFn(i, 8, false); }
  for (let i = 0; i < 8; i++) { setFn(size - 1 - i, 8, false); setFn(8, size - 1 - i, false); }
  setFn(8, size - 8, true);

  // Placement en zigzag des bits de données
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const y = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const x = right - dx;
        if (!fn[y][x]) {
          mod[y][x] = bitIdx < totalBits && ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
      }
    }
  }

  // Choix du meilleur masque (0..7) par pénalité de lignes/colonnes & ratio sombre
  const maskFn = (m: number, x: number, y: number) => [
    (x + y) % 2 === 0,
    y % 2 === 0,
    x % 3 === 0,
    (x + y) % 3 === 0,
    ((y >> 1) + Math.floor(x / 3)) % 2 === 0,
    ((x * y) % 2) + ((x * y) % 3) === 0,
    (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ][m];

  const writeFormat = (grid: boolean[][], mask: number) => {
    const fb = formatBits(eccBits, mask);
    for (let i = 0; i <= 5; i++) grid[i][8] = ((fb >> i) & 1) === 1;
    grid[7][8] = ((fb >> 6) & 1) === 1;
    grid[8][8] = ((fb >> 7) & 1) === 1;
    grid[8][7] = ((fb >> 8) & 1) === 1;
    for (let i = 9; i < 15; i++) grid[8][14 - i] = ((fb >> i) & 1) === 1;
    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = ((fb >> i) & 1) === 1;
    for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = ((fb >> i) & 1) === 1;
    grid[size - 8][8] = true;
  };

  let best = mod;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const cand = mod.map((row, y) => row.map((v, x) => (fn[y][x] ? v : v !== maskFn(m, x, y))));
    writeFormat(cand, m);
    let score = 0;
    let dark = 0;
    for (let y = 0; y < size; y++) {
      let runR = 1, runC = 1;
      for (let x = 0; x < size; x++) {
        if (cand[y][x]) dark++;
        if (x > 0) { runR = cand[y][x] === cand[y][x - 1] ? runR + 1 : 1; if (runR === 5) score += 3; else if (runR > 5) score++; }
        if (x > 0) { runC = cand[x][y] === cand[x - 1][y] ? runC + 1 : 1; if (runC === 5) score += 3; else if (runC > 5) score++; }
        if (x > 0 && y > 0 && cand[y][x] === cand[y][x - 1] && cand[y][x] === cand[y - 1][x] && cand[y][x] === cand[y - 1][x - 1]) score += 3;
      }
    }
    score += Math.abs(Math.round((dark * 100) / (size * size)) - 50) * 2;
    if (score < bestScore) { bestScore = score; best = cand; }
  }
  return best;
}

// Génère un SVG QR Code 100 % local avec quiet-zone réglementaire (border = 4).
export async function buildQrSvg(text: string): Promise<SVGSVGElement> {
  const mat = encodeQrMatrix(text);
  const border = 4;
  const total = mat.length + border * 2;
  let d = '';
  for (let y = 0; y < mat.length; y++) {
    for (let x = 0; x < mat.length; x++) {
      if (mat[y][x]) d += `M${x + border} ${y + border}h1v1h-1z`;
    }
  }
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${total} ${total}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR Code du salon P2P');
  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(total));
  bg.setAttribute('height', String(total));
  bg.setAttribute('fill', '#ffffff');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', '#000000');
  svg.append(bg, path);
  return svg;
}
