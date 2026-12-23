import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const manifest = new URL('../../fxmanifest.lua', import.meta.url);
const packageFile = new URL('../package.json', import.meta.url);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

function release(args) {
  const [bump, flag] = args;
  const index = ['major', 'minor', 'patch'].indexOf(bump);
  if (index < 0 || args.length > 2 || (args.length === 2 && flag !== '--apply')) {
    throw new Error('Usage: pnpm release <major|minor|patch> [--apply]');
  }
  if (git('rev-parse', '--show-prefix')) throw new Error('Expected the resource at the Git root.');

  const source = readFileSync(manifest, 'utf8');
  const matches = [...source.matchAll(/^[ \t]*version[ \t]+(['"])(\d+\.\d+\.\d+)\1/gm)];
  if (matches.length !== 1) throw new Error('Expected one major.minor.patch version in fxmanifest.lua.');
  const [match] = matches;
  const current = match[2];
  const parts = current.split('.').map(Number);
  parts[index]++;
  parts.fill(0, index + 1);
  const next = parts.join('.');
  const packageSource = readFileSync(packageFile, 'utf8');
  const packageVersion = JSON.parse(packageSource).version;
  const packageUpdated = packageSource.replace(/^([ \t]*"version"\s*:\s*)"[^"]*"/m, `$1"${next}"`);
  if (JSON.parse(packageUpdated).version !== next) throw new Error('Cannot update web/package.json version.');
  if (packageVersion !== current) console.warn(`web/package.json will change from ${packageVersion} to ${next} on apply.`);
  const tag = 'v' + next;
  const message = 'Release ' + tag;
  console.log('SY_SmartPhone ' + current + ' -> ' + next + ' | ' + message);

  if (git('tag', '--list', tag)) throw new Error(tag + ' already exists locally.');
  const dirty = git('status', '--porcelain');
  if (!flag) {
    if (dirty) console.warn('Commit or stash pending changes before applying.');
    console.log('Preview only. Add --apply to commit and tag locally.');
    return;
  }
  if (dirty) throw new Error('Commit or stash pending changes before releasing.');
  if (!git('branch', '--show-current')) throw new Error('Check out a branch before releasing.');

  const updated = source.replace(match[0], match[0].replace(current, next));
  try {
    writeFileSync(manifest, updated);
    writeFileSync(packageFile, packageUpdated);
    git('commit', '--only', '-m', message, '--', 'fxmanifest.lua', 'web/package.json');
  } catch (error) {
    if (readFileSync(manifest, 'utf8') === updated) writeFileSync(manifest, source);
    if (readFileSync(packageFile, 'utf8') === packageUpdated) writeFileSync(packageFile, packageSource);
    throw error;
  }
  const commit = git('rev-parse', 'HEAD');
  try {
    git('tag', '-a', tag, '-m', message, commit);
  } catch (error) {
    console.error('Commit created. Retry tagging with git tag -a ' + tag + ' -m "' + message + '" ' + commit);
    throw error;
  }
  console.log('Created ' + tag + ' locally at ' + commit + '. Nothing pushed.');
}

try {
  release(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
