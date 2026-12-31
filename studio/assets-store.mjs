import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, METHODS, SIZES, STYLES } from './public/presets.js';
import { writeFileAtomic } from './fs-utils.mjs';
import { HttpError } from './http-utils.mjs';

// Dùng chung danh sách với giao diện để hai bên không lệch nhau
const FIELD_OPTIONS = {
  category: new Set(CATEGORIES.map((o) => o.value)),
  method: new Set(METHODS.map((o) => o.value)),
  size: new Set(SIZES.map((o) => o.value)),
  style: new Set(['', ...STYLES.map((o) => o.value)]),
};

// Trả về các trường lựa chọn hợp lệ có trong body.
// current: asset đang có; giá trị cũ (chữ tự do) gửi lại y nguyên thì vẫn nhận.
export function pickOptionFields(body, current = {}) {
  const picked = {};
  for (const [field, allowed] of Object.entries(FIELD_OPTIONS)) {
    if (body[field] === undefined) continue;
    const value = typeof body[field] === 'string' ? body[field].trim() : null;
    if (value === null || (!allowed.has(value) && value !== current[field])) {
      throw new HttpError(400, `Giá trị ${field} không hợp lệ`);
    }
    picked[field] = value;
  }
  return picked;
}

export function slugify(input) {
  return (
    String(input || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `asset-${Date.now()}`
  );
}

export function toRelativePosix(absPath, fromDir) {
  return path.relative(fromDir, absPath).split(path.sep).join('/');
}

function normalizeVersionFile(rawFile, folderId) {
  let fileName = String(rawFile || '').trim().replace(/\\/g, '/');
  if (!fileName) return { fileName: '', url: '' };

  const prefix = `assets/${folderId}/`;
  const stripped = fileName.replace(/^\/+/, '');
  if (stripped.startsWith(prefix)) {
    fileName = stripped.slice(prefix.length);
  } else if (fileName.startsWith('/assets/')) {
    return { fileName, url: fileName };
  } else {
    fileName = stripped;
  }

  const encodedRel = fileName
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map(encodeURIComponent)
    .join('/');

  return {
    fileName,
    url: `/assets/${encodeURIComponent(folderId)}/${encodedRel}`,
  };
}

export function createAssetsStore({ rootDir, assetsDir, isRunning }) {
  function ensureAssetsDir() {
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }
  }

  function getAssetDir(id) {
    // id chính là tên thư mục: chỉ nhận một tên đơn, không nhận đường dẫn
    const name = String(id || '');
    if (!name || name.startsWith('.') || /[/\\\0]/.test(name)) return null;
    return path.join(assetsDir, name);
  }

  function normalizeAsset(raw, folderId) {
    const id = folderId; // tên thư mục là id chuẩn, kể cả khi asset.json ghi khác
    const folderPath = path.join(assetsDir, folderId);
    const specPath = path.join(folderPath, 'asset.json');
    const versions = Array.isArray(raw.versions)
      ? raw.versions.map((v) => {
          const { fileName, url } = normalizeVersionFile(v.file, folderId);
          return { ...v, file: fileName, url };
        })
      : [];

    return {
      id,
      title: raw.title || id,
      category: raw.category || 'icon',
      method: raw.method || 'code-svg',
      size: raw.size || '256x256',
      style: raw.style || '',
      prompt: raw.prompt || '',
      versions,
      createdAt: raw.createdAt || null,
      updatedAt: raw.updatedAt || raw.createdAt || null,
      folderPath: toRelativePosix(folderPath, rootDir),
      specPath: toRelativePosix(specPath, rootDir),
      running: Boolean(isRunning?.(id)),
    };
  }

  function readAllAssets() {
    ensureAssetsDir();
    const entries = fs.readdirSync(assetsDir, { withFileTypes: true });
    const assets = [];
    const errors = [];

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const specPath = path.join(assetsDir, entry.name, 'asset.json');
      if (!fs.existsSync(specPath)) continue;
      try {
        const raw = JSON.parse(fs.readFileSync(specPath, 'utf-8'));
        assets.push(normalizeAsset(raw, entry.name));
      } catch (err) {
        console.warn(`[studio] Bỏ qua file lỗi ${specPath}:`, err.message);
        errors.push({ id: entry.name, specPath: toRelativePosix(specPath, rootDir), message: err.message });
      }
    }

    assets.sort((a, b) => {
      const ta = new Date(a.updatedAt || 0).getTime();
      const tb = new Date(b.updatedAt || 0).getTime();
      return tb - ta;
    });

    return { assets, errors };
  }

  function readSingleAsset(id) {
    const dir = getAssetDir(id);
    if (!dir) return null;
    const specPath = path.join(dir, 'asset.json');
    if (!fs.existsSync(specPath)) return null;
    const raw = JSON.parse(fs.readFileSync(specPath, 'utf-8'));
    return { raw, specPath, dir, folderId: id };
  }

  function writeSingleAsset(id, data) {
    const dir = getAssetDir(id);
    if (!dir) throw new Error('Invalid asset id');
    fs.mkdirSync(dir, { recursive: true });
    const specPath = path.join(dir, 'asset.json');
    const toSave = {
      ...data, // giữ các trường riêng có sẵn trong asset.json
      id,
      title: data.title,
      category: data.category,
      method: data.method,
      size: data.size,
      style: data.style,
      prompt: data.prompt,
      versions: (data.versions || []).map(({ url, ...rest }) => rest),
      createdAt: data.createdAt,
      updatedAt: new Date().toISOString(),
    };
    writeFileAtomic(specPath, JSON.stringify(toSave, null, 2) + '\n');
    return normalizeAsset(toSave, path.basename(dir));
  }

  return {
    ensureAssetsDir,
    getAssetDir,
    normalizeAsset,
    readAllAssets,
    readSingleAsset,
    writeSingleAsset,
  };
}
