import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const { BEFORE, GITHUB_OUTPUT } = process.env;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

function versionAt(ref) {
  const source = git('show', ref + ':fxmanifest.lua');
  const matches = [...source.matchAll(/^[ \t]*version[ \t]+(['"])(\d+\.\d+\.\d+)\1/gm)];
  if (matches.length !== 1) throw new Error('Expected one resource version at ' + ref);
  return matches[0][2];
}

if (!BEFORE || /^0+$/.test(BEFORE)) {
  console.log('No previous main revision to compare.');
} else {
  const previous = versionAt(BEFORE);
  const current = versionAt('HEAD');
  if (JSON.parse(readFileSync('web/package.json', 'utf8')).version !== current) {
    throw new Error('web/package.json and fxmanifest.lua versions must match.');
  }
  if (current !== previous) {
    const old = previous.split('.').map(Number);
    const difference = current.split('.').map((part, i) => Number(part) - old[i]).find(Boolean);
    if (!(difference > 0)) throw new Error('Resource version must increase.');
    const tag = 'v' + current;
    if (git('tag', '--list', tag) && git('rev-parse', tag + '^{commit}') !== git('rev-parse', 'HEAD')) {
      throw new Error(tag + ' already points to a different commit.');
    }
    appendFileSync(GITHUB_OUTPUT, 'tag=' + tag + '\n');
  }
}
