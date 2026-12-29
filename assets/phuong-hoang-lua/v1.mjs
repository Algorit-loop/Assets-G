// Phượng hoàng lửa — pixel art 16-bit, lưới 64x64 phóng 4x (PNG 256x256, nền trong suốt).
// Chạy: node v1.mjs <file-ra.png>   (không ghi đè file đã có)
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const N = 64, S = 4;
const C = {
  o: '#3a0a1e', // viền
  d: '#8c1426', r: '#d0281e', f: '#f4601c', a: '#ff9a1f',
  y: '#ffd234', l: '#fff08a', w: '#fffbe6', e: '#22b8d8',
};
const px = Array.from({ length: N }, () => Array(N).fill(null));
const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) px[y][x] = c; };

// Tô đa giác theo tâm pixel; mirror = vẽ thêm bản đối xứng qua giữa.
function poly(c, pts, mirror = false) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = x + 0.5, Y = y + 0.5;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j];
      if ((ay > Y) !== (by > Y) && X < ((bx - ax) * (Y - ay)) / (by - ay) + ax) inside = !inside;
    }
    if (inside) { set(x, y, c); if (mirror) set(N - 1 - x, y, c); }
  }
}

// --- Đuôi: ba dải lửa uốn lượn ---
poly('d', [[28,42],[23,48],[17,51],[11,50],[14,54],[20,55],[18,59],[25,56],[30,49]], true);
poly('r', [[29,43],[24,49],[18,52],[15,52],[21,53],[21,56],[26,53],[31,46]], true);
poly('f', [[29,44],[25,49],[21,52],[25,52],[30,47]], true);
poly('d', [[27,42],[37,42],[37,49],[40,54],[38,59],[33,63],[34,58],[30,55],[26,50]]);
poly('r', [[28,43],[36,43],[35,49],[38,54],[37,58],[35,60],[35,56],[31,53],[28,49]]);
poly('f', [[29,43],[35,43],[33,49],[36,55],[33,53],[30,49]]);
poly('a', [[30,43],[34,43],[32,49],[33,52],[31,49]]);
poly('y', [[31,43],[33,43],[32,47]]);

// --- Cánh: xếp lớp từ ngoài (đỏ sẫm) vào trong (vàng) ---
poly('d', [[28,30],[21,21],[13,12],[2,3],[5,11],[0,12],[6,19],[1,22],[8,27],[4,31],[12,34],[9,39],[17,39],[16,44],[23,40],[29,40]], true);
poly('r', [[28,31],[21,23],[14,15],[5,7],[8,14],[4,14],[10,21],[5,23],[12,28],[8,31],[15,33],[13,37],[19,36],[19,40],[24,38],[29,38]], true);
poly('f', [[28,31],[21,24],[14,17],[9,12],[12,19],[9,19],[15,25],[11,25],[17,30],[14,31],[20,33],[18,35],[24,34],[24,37],[29,37]], true);
poly('a', [[29,31],[22,25],[15,19],[18,25],[16,25],[21,29],[18,29],[24,33],[23,34],[29,36]], true);
poly('y', [[29,31],[23,27],[19,23],[22,28],[21,28],[25,31],[24,32],[29,35]], true);
poly('l', [[29,32],[25,29],[27,32],[29,34]], true);

// --- Thân ---
poly('r', [[28,28],[36,28],[39,33],[38,39],[35,45],[32,47],[29,45],[26,39],[25,33]]);
poly('f', [[29,29],[35,29],[37,34],[36,39],[32,45],[28,39],[27,34]]);
poly('a', [[30,30],[34,30],[35,35],[34,39],[32,43],[30,39],[29,35]]);
poly('y', [[30,31],[34,31],[34,36],[32,40],[30,36]]);
poly('l', [[31,31],[33,31],[33,35],[32,37],[31,35]]);
for (const [x, y] of [[30,37],[33,37],[31,40],[32,40]]) set(x, y, 'f'); // lông ngực

// --- Cổ và đầu quay sang trái ---
poly('r', [[29,30],[29,23],[27,21],[27,17],[30,14],[35,15],[37,19],[35,24],[36,30]]);
poly('f', [[30,30],[30,22],[28,20],[29,17],[31,15],[34,16],[35,19],[33,24],[35,30]]);
poly('a', [[31,30],[31,22],[29,19],[31,17],[33,18],[32,24],[33,30]]);
// mào lửa
poly('d', [[31,15],[33,9],[39,3],[38,8],[44,7],[40,12],[45,14],[38,16],[36,19]]);
poly('f', [[32,15],[34,10],[37,7],[36,11],[41,9],[38,13],[41,14],[36,16]]);
poly('y', [[33,15],[35,11],[35,13],[38,12],[35,16]]);
// mỏ
poly('y', [[28,18],[22,20],[24,21],[23,23],[28,22]]);
for (const [x, y] of [[24,20],[25,20],[26,20],[27,20]]) set(x, y, 'a');
set(23, 22, 'a');

// --- Viền tự động quanh hình ---
const edge = [];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
  if (!px[y][x] && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => px[y + dy]?.[x + dx])) edge.push([x, y]);
for (const [x, y] of edge) set(x, y, 'o');

// --- Chi tiết đè lên viền ---
// mắt
set(29,18,'o'); set(30,18,'w'); set(31,18,'e'); set(30,19,'o'); set(31,19,'o');
set(29,17,'o'); set(30,17,'o'); set(31,17,'o'); set(32,17,'o');
// tàn lửa rời
for (const [x, y, c] of [[17,6,'a'],[17,5,'y'],[49,4,'f'],[23,11,'f'],[52,45,'a'],[52,44,'y'],[9,46,'f'],[45,57,'a'],[20,62,'f'],[57,37,'f'],[5,36,'a']]) set(x, y, c);

// --- Xuất PNG ---
const raw = Buffer.alloc((N * S * 4 + 1) * N * S);
for (let y = 0; y < N * S; y++) for (let x = 0; x < N * S; x++) {
  const k = px[(y / S) | 0][(x / S) | 0];
  if (!k) continue;
  const i = y * (N * S * 4 + 1) + 1 + x * 4;
  raw.writeUIntBE(parseInt(C[k].slice(1), 16), i, 3);
  raw[i + 3] = 255;
}
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N * S, 0); ihdr.writeUInt32BE(N * S, 4); ihdr[8] = 8; ihdr[9] = 6;
writeFileSync(process.argv[2], Buffer.concat([
  Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
]), { flag: 'wx' });
