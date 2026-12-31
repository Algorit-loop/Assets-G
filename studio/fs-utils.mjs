import fs from 'node:fs';
import path from 'node:path';

let tmpSeq = 0;

// Ghi ra file tạm rồi đổi tên, để không ai đọc phải file mới ghi được một nửa
export function writeFileAtomic(filePath, text) {
  tmpSeq += 1;
  const tmpPath = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${process.pid}.${tmpSeq}.tmp`);
  const mode = fs.existsSync(filePath) ? fs.statSync(filePath).mode & 0o777 : 0o666;
  try {
    fs.writeFileSync(tmpPath, text, { encoding: 'utf-8', mode });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
}
