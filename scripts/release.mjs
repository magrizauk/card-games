// Builds a new Windows installer.
//   npm run release            same version as now (rebuild)
//   npm run release -- patch   0.1.0 -> 0.1.1   (fixes)
//   npm run release -- minor   0.1.0 -> 0.2.0   (new games or features)
//   npm run release -- 1.0.0   an exact version
// Bumps the version in package.json, package-lock.json and src-tauri/Cargo.toml
// (tauri.conf.json reads it from package.json), builds the NSIS installer and
// copies it to release/Grand-Deck-<version>-setup.exe.
// Installing a newer version over an older one upgrades in place and keeps
// settings, statistics and saved games.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = (p) => join(root, p);
const pkg = JSON.parse(readFileSync(file('package.json'), 'utf8'));

const arg = process.argv[2];
const [maj, min, pat] = pkg.version.split('.').map(Number);
const next =
  !arg ? pkg.version
  : arg === 'patch' ? `${maj}.${min}.${pat + 1}`
  : arg === 'minor' ? `${maj}.${min + 1}.0`
  : arg === 'major' ? `${maj + 1}.0.0`
  : arg;
if (!/^\d+\.\d+\.\d+$/.test(next)) {
  console.error(`"${arg}" is not a version: use patch, minor, major or a number like 1.2.3`);
  process.exit(1);
}
const older = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
};
if (older(next, pkg.version)) {
  console.error(`${next} is older than the current ${pkg.version}; installers only upgrade forwards.`);
  process.exit(1);
}

if (next !== pkg.version) {
  pkg.version = next;
  writeFileSync(file('package.json'), JSON.stringify(pkg, null, 2) + '\n');
  const lock = JSON.parse(readFileSync(file('package-lock.json'), 'utf8'));
  lock.version = next;
  if (lock.packages?.['']) lock.packages[''].version = next;
  writeFileSync(file('package-lock.json'), JSON.stringify(lock, null, 2) + '\n');
  const cargo = readFileSync(file('src-tauri/Cargo.toml'), 'utf8');
  writeFileSync(file('src-tauri/Cargo.toml'), cargo.replace(/^version = ".*"$/m, `version = "${next}"`));
  console.log(`Version is now ${next}`);
}

execSync('npm test', { cwd: root, stdio: 'inherit' });
execSync('npx tauri build', { cwd: root, stdio: 'inherit' });

const nsis = file('src-tauri/target/release/bundle/nsis');
// Newest first: the folder keeps older builds (and ones made under an earlier app name) with the same version.
const exe = readdirSync(nsis)
  .filter((f) => f.endsWith('-setup.exe') && f.includes(`_${next}_`))
  .sort((a, b) => statSync(join(nsis, b)).mtimeMs - statSync(join(nsis, a)).mtimeMs)[0];
if (!exe) {
  console.error(`No installer for ${next} found in ${nsis}`);
  process.exit(1);
}
mkdirSync(file('release'), { recursive: true });
const dest = file(`release/Grand-Deck-${next}-setup.exe`);
copyFileSync(join(nsis, exe), dest);
console.log(`\nInstaller: ${dest}`);
if (arg) console.log(`Commit the version bump: git commit -am "Release ${next}" && git tag v${next} && git push --follow-tags`);
