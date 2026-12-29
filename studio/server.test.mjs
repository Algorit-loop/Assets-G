import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('./server.mjs', import.meta.url));
let dir;
let child;
let base;

const specPath = (id) => path.join(dir, id, 'asset.json');
const readSpec = (id) => JSON.parse(fs.readFileSync(specPath(id), 'utf-8'));

function writeSpec(id, extra = {}) {
  fs.mkdirSync(path.join(dir, id), { recursive: true });
  const spec = {
    id,
    title: id,
    category: 'icon',
    method: 'code-svg',
    status: 'review',
    size: '256x256',
    style: 'cel-shaded',
    prompt: 'cũ',
    versions: [{ version: 'v1', file: 'v1.svg' }],
    feedback: [],
    ...extra,
  };
  fs.writeFileSync(specPath(id), JSON.stringify(spec));
}

async function api(method, url, body, headers = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

// Gửi nửa body, chạy action, rồi mới gửi nốt
function slowRequest(method, url, body, action) {
  return new Promise((resolve, reject) => {
    const text = JSON.stringify(body);
    const req = http.request(base + url, { method, headers: { 'Content-Type': 'application/json' } }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.write(text.slice(0, 5));
    setTimeout(() => {
      action();
      req.end(text.slice(5));
    }, 200);
  });
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-test-'));
  child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, ASSETS_DIR: dir, HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  base = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (chunk) => {
      out += chunk;
      const match = out.match(/localhost:(\d+)/);
      if (match) resolve(`http://127.0.0.1:${match[1]}`);
    });
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`Server thoát sớm, mã ${code}`)));
  });
});

after(() => {
  child?.kill();
  fs.rmSync(dir, { recursive: true, force: true });
});

beforeEach(() => {
  for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
});

test('tạo asset với giá trị mặc định, trùng tên thì đổi id', async () => {
  const first = await api('POST', '/api/assets', { title: 'Khiên gỗ' });
  assert.equal(first.status, 201);
  assert.equal(first.data.id, 'khien-go');
  assert.equal(first.data.status, 'idea');
  assert.equal(first.data.size, '256x256');
  const second = await api('POST', '/api/assets', { title: 'Khiên gỗ' });
  assert.equal(second.status, 201);
  assert.notEqual(second.data.id, 'khien-go');
});

test('từ chối giá trị ngoài danh sách khi tạo và sửa', async () => {
  writeSpec('a');
  for (const bad of [{ category: 'xyz' }, { method: 'xyz' }, { size: 'abc' }, { style: 'xyz' }, { size: 5 }]) {
    assert.equal((await api('POST', '/api/assets', { title: 'b', ...bad })).status, 400);
    assert.equal((await api('PATCH', '/api/assets/a', bad)).status, 400);
  }
  assert.equal((await api('PATCH', '/api/assets/a', { status: 'xyz' })).status, 400);
  assert.deepEqual(fs.readdirSync(dir), ['a']);
});

test('asset cũ có style chữ tự do vẫn sửa được, giữ trường riêng', async () => {
  writeSpec('a', { style: 'bold outline', custom: 1 });
  const res = await api('PATCH', '/api/assets/a', { prompt: 'mới', style: 'bold outline' });
  assert.equal(res.status, 200);
  assert.equal(readSpec('a').style, 'bold outline');
  assert.equal(readSpec('a').prompt, 'mới');
  assert.equal(readSpec('a').custom, 1);
});

test('ghi chú: nhận bản có thật, từ chối bản không tồn tại', async () => {
  writeSpec('a');
  assert.equal((await api('POST', '/api/assets/a/feedback', { comment: 'x', version: 'v99' })).status, 400);
  assert.equal((await api('POST', '/api/assets/a/feedback', { comment: ' ' })).status, 400);
  const ok = await api('POST', '/api/assets/a/feedback', { comment: 'x', version: 'v1', status: 'revision' });
  assert.equal(ok.status, 201);
  assert.equal(readSpec('a').feedback.length, 1);
  assert.equal(readSpec('a').status, 'revision');
});

test('không làm mất bản AI vừa thêm trong lúc request đang gửi', async () => {
  const addV2 = () => writeSpec('a', { versions: [{ version: 'v1' }, { version: 'v2' }] });
  for (const [method, url, body] of [
    ['PATCH', '/api/assets/a', { prompt: 'mới' }],
    ['POST', '/api/assets/a/feedback', { comment: 'x', version: 'v1' }],
  ]) {
    writeSpec('a');
    assert.ok((await slowRequest(method, url, body, addV2)) < 300);
    assert.deepEqual(readSpec('a').versions.map((v) => v.version), ['v1', 'v2']);
  }
  assert.deepEqual(fs.readdirSync(path.join(dir, 'a')), ['asset.json']);
});

test('xóa thì chuyển vào .trash và không đọc được qua web', async () => {
  writeSpec('a');
  assert.equal((await api('DELETE', '/api/assets/a')).status, 200);
  const [trashed] = fs.readdirSync(path.join(dir, '.trash'));
  assert.ok(fs.existsSync(path.join(dir, '.trash', trashed, 'asset.json')));
  assert.equal((await api('GET', `/assets/.trash/${trashed}/asset.json`)).status, 403);
  assert.equal((await api('PATCH', '/api/assets/a', {})).status, 404);
});

test('asset.json hỏng được báo trong errors, asset khác vẫn hiện', async () => {
  writeSpec('a');
  writeSpec('b');
  fs.writeFileSync(specPath('b'), '{');
  const { data } = await api('GET', '/api/assets');
  assert.deepEqual(data.assets.map((x) => x.id), ['a']);
  assert.deepEqual(data.errors.map((x) => x.id), ['b']);
});

test('chặn request khác nguồn', async () => {
  const res = await api('POST', '/api/assets', { title: 'x' }, { Origin: 'http://evil.example' });
  assert.equal(res.status, 403);
});

test('truy cập trực tiếp /asset/<id> trả về trang index.html', async () => {
  const res = await fetch(`${base}/asset/gold-coin`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/html/);
});

test('yêu cầu sửa: chỉ cho 1 lần chờ AI, sửa giữ nguyên trạng thái, xóa quay về trạng thái cũ', async () => {
  writeSpec('a', { status: 'review', versions: [{ version: 'v1', file: 'v1.svg', createdAt: '2026-12-29T01:00:00.000Z' }] });

  const first = await api('POST', '/api/assets/a/feedback', {
    comment: 'đổi màu xanh',
    version: 'v1',
    status: 'revision',
  });
  assert.equal(first.status, 201);
  assert.equal(first.data.status, 'revision');
  assert.ok(first.data.pendingFeedbackId);

  // Chặn gửi thêm yêu cầu sửa khi AI chưa làm
  const dup = await api('POST', '/api/assets/a/feedback', {
    comment: 'thêm yêu cầu 2',
    version: 'v1',
    status: 'revision',
  });
  assert.equal(dup.status, 409);

  // Chỉnh sửa yêu cầu đang chờ: giữ nguyên status = revision
  const fbId = first.data.pendingFeedbackId;
  const edited = await api('PATCH', `/api/assets/a/feedback/${fbId}`, { comment: 'đổi màu đỏ' });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.status, 'revision');
  assert.equal(edited.data.pendingFeedbackId, fbId);
  assert.equal(readSpec('a').feedback[0].comment, 'đổi màu đỏ');

  // Xóa yêu cầu đang chờ: quay lại trạng thái cũ (review)
  const deleted = await api('DELETE', `/api/assets/a/feedback/${fbId}`);
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.status, 'review');
  assert.equal(deleted.data.pendingFeedbackId, null);
  assert.equal(readSpec('a').feedback.length, 0);
});

test('mô tả yêu cầu: Update 1 lần lưu bản cũ và hỗ trợ Quay lại', async () => {
  writeSpec('a', { status: 'review', prompt: 'mô tả gốc' });

  const updated = await api('PATCH', '/api/assets/a', {
    prompt: 'mô tả mới',
    savePreviousPrompt: true,
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.prompt, 'mô tả mới');
  assert.equal(updated.data.hasPendingPromptUpdate, true);

  // Không cho Update tiếp khi chưa Quay lại
  const blocked = await api('PATCH', '/api/assets/a', {
    prompt: 'mô tả lần 2',
    savePreviousPrompt: true,
  });
  assert.equal(blocked.status, 409);

  // Quay lại mô tả cũ
  const reverted = await api('PATCH', '/api/assets/a', { revertPrompt: true });
  assert.equal(reverted.status, 200);
  assert.equal(reverted.data.prompt, 'mô tả gốc');
  assert.equal(reverted.data.hasPendingPromptUpdate, false);
  assert.equal(readSpec('a').previousPrompt, undefined);
});
