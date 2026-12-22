const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const root = path.resolve(__dirname, '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
let vite;
let electron;
let stopping = false;

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of [electron, vite]) {
    if (child && !child.killed) child.kill();
  }
}

function waitForServer(url, attempts = 60) {
  return new Promise((resolve, reject) => {
    let count = 0;
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (++count >= attempts) reject(new Error('Vite no respondió en http://127.0.0.1:3000'));
        else setTimeout(check, 500);
      });
      req.setTimeout(1000, () => req.destroy());
    };
    check();
  });
}

vite = spawn(npm, ['run', 'dev'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
vite.on('exit', (code) => { if (!stopping && code) { stop(); process.exitCode = code; } });

waitForServer('http://127.0.0.1:3000')
  .then(() => {
    if (stopping) return;
    const bin = process.platform === 'win32' ? 'electron.cmd' : 'electron';
    const executable = path.join(root, 'node_modules', '.bin', bin);
    electron = spawn(executable, ['.'], {
      cwd: root,
      env: { ...process.env, VITE_DEV_SERVER_URL: 'http://127.0.0.1:3000' },
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    electron.on('exit', (code) => { stop(); process.exitCode = code || 0; });
  })
  .catch((error) => { console.error(error.message); stop(); process.exitCode = 1; });

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
