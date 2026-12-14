#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const appJsonPath = path.join(projectRoot, 'app.json');
const args = process.argv.slice(2);

const getArgValue = (prefix, fallback) => {
  const found = args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : fallback;
};

const channel = getArgValue('--channel=', 'production');
const environment = getArgValue('--environment=', channel);
const noBump = args.includes('--no-bump');
const messageFlag = getArgValue('--message=', '');
const positionalMsg = args.find((a) => !a.startsWith('-'));

const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
const currentVersion = appJson.expo?.version || '1.0.0';

let nextVersion = currentVersion;
if (!noBump) {
  const parts = currentVersion.split('.').map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  nextVersion = parts.join('.');
  appJson.expo.version = nextVersion;
  if (!appJson.expo.runtimeVersion) {
    appJson.expo.runtimeVersion = '1.0.0';
  }
  fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n', 'utf8');
  console.log(`Versi dinaikkan: v${currentVersion} -> v${nextVersion} (runtimeVersion: ${appJson.expo.runtimeVersion})`);
}

const message = messageFlag || positionalMsg || `OTA update v${nextVersion}`;
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

const result = spawnSync(
  npxCmd,
  [
    '--yes',
    'eas-cli@latest',
    'update',
    '--channel',
    channel,
    '--environment',
    environment,
    '--message',
    message,
    '--non-interactive',
  ],
  { cwd: projectRoot, stdio: 'inherit' }
);

const distDir = path.join(projectRoot, 'dist');
if (fs.existsSync(distDir)) {
  fs.rmSync(distDir, { recursive: true, force: true });
}

process.exit(result.status ?? 1);
