#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PID_FILE = path.join(ROOT_DIR, '.studio.pid');
const LOG_FILE = path.join(ROOT_DIR, '.studio.log');
const SERVER_SCRIPT = path.join(ROOT_DIR, 'studio', 'server.mjs');
const HOST = process.env.HOST || '0.0.0.0';
const PORT = process.env.PORT || '4173';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRunning(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function readPid() {
  if (!fs.existsSync(PID_FILE)) return null;
  const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
  const pid = Number(raw);
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

function removePidFile() {
  fs.rmSync(PID_FILE, { force: true });
}

async function start() {
  const oldPid = readPid();
  if (oldPid && isRunning(oldPid)) {
    console.log(`Server đang chạy (PID: ${oldPid}) tại http://localhost:${PORT} (bind ${HOST}:${PORT})`);
    return;
  }
  removePidFile();

  const logFd = fs.openSync(LOG_FILE, 'w');
  let child;
  try {
    child = spawn(process.execPath, [SERVER_SCRIPT], {
      cwd: ROOT_DIR,
      env: { ...process.env, HOST, PORT },
      detached: true,
      stdio: ['ignore', logFd, logFd],
      windowsHide: true,
    });
  } finally {
    fs.closeSync(logFd);
  }

  child.on('error', (err) => {
    console.error(`Không thể khởi chạy server: ${err.message}`);
  });
  child.unref();

  const serverPid = child.pid;
  if (!serverPid) {
    console.error(`Khởi động thất bại. Xem log tại ${LOG_FILE}`);
    process.exit(1);
  }

  fs.writeFileSync(PID_FILE, `${serverPid}\n`, 'utf8');

  await sleep(500);
  if (isRunning(serverPid)) {
    console.log(`Đã khởi động 2D Asset Studio (PID: ${serverPid})`);
    console.log(`Truy cập: http://localhost:${PORT} (bind ${HOST}:${PORT})`);
    console.log(`Log: ${LOG_FILE}`);
  } else {
    removePidFile();
    console.error(`Khởi động thất bại. Xem log tại ${LOG_FILE}`);
    process.exit(1);
  }
}

async function stop() {
  if (!fs.existsSync(PID_FILE)) {
    console.log(`Server không chạy (không tìm thấy file ${PID_FILE}).`);
    return;
  }

  const pid = readPid();
  if (!pid) {
    removePidFile();
    console.log('PID rỗng hoặc không hợp lệ, đã xóa file PID.');
    return;
  }

  if (isRunning(pid)) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch (err) {
      if (err?.code !== 'ESRCH') throw err;
    }

    for (let i = 0; i < 20; i += 1) {
      if (!isRunning(pid)) break;
      await sleep(100);
    }

    if (isRunning(pid)) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch (err) {
        if (err?.code !== 'ESRCH') throw err;
      }
    }

    console.log(`Đã dừng 2D Asset Studio (PID: ${pid}).`);
  } else {
    console.log(`Tiến trình (PID: ${pid}) đã dừng từ trước.`);
  }

  removePidFile();
}

function status() {
  const pid = readPid();
  if (pid && isRunning(pid)) {
    console.log(`Server đang chạy (PID: ${pid}) tại http://localhost:${PORT} (bind ${HOST}:${PORT})`);
    return;
  }
  console.log('Server đang dừng.');
  process.exit(1);
}

function printUsage() {
  console.log('Cách dùng: node studio.mjs <start|stop|restart|status>');
  console.log('Biến môi trường hỗ trợ: HOST (mặc định 0.0.0.0), PORT (mặc định 4173)');
}

const command = (process.argv[2] || '').toLowerCase();

switch (command) {
  case 'start':
    await start();
    break;
  case 'stop':
    await stop();
    break;
  case 'restart':
    await stop();
    await start();
    break;
  case 'status':
    status();
    break;
  default:
    printUsage();
    process.exit(1);
}
