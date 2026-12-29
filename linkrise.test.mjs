import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

function run(mode, names, ...args) {
  const dir = mkdtempSync(join(tmpdir(), 'linkrise-'));
  try {
    for (const name of names) writeFileSync(join(dir, name), name.startsWith('empty') ? '' : 'sample');
    const cli = fileURLToPath(new URL('./linkrise.mjs', import.meta.url));
    const p = spawnSync(process.execPath, [cli, mode, dir, ...args, '--json'], { encoding: 'utf8' });
    assert.equal(p.error, undefined);
    return { code: p.status, ...JSON.parse(p.stdout || '{}') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('frame boundaries and gaps', () => {
  const r = run('frames', ['a002.exr', 'a5.EXR'], '--range', '1:6');
  assert.equal(r.code, 1);
  assert.deepEqual(r.results[0].missing, ['1', '3-4', '6']);
});
test('duplicate frame numbers and empty files', () => {
  const [r] = run('frames', ['empty1.png', 'empty2.png', 'empty02.png']).results;
  assert.deepEqual(r.missing, ['1-2']);
  assert.equal(r.duplicates.length, 1);
  assert.equal(r.empty.length, 3);
});
test('separate shots and ignored images', () => {
  const r = run('frames', ['A01.png', 'B09.png', 'logo.png']);
  assert.equal(r.code, 0);
  assert.equal(r.results.length, 2);
  assert.deepEqual(r.ignored, ['logo.png']);
});
test('tiles are checked separately', () => {
  const r = run('maps', ['rock_base_color.1001.png', 'rock_normal_gl.1001.exr',
    'rock_rough.1001.png', 'rock_albedo.1002.png']);
  assert.equal(r.results[0].ok, true);
  assert.deepEqual(r.results[1].missing, ['normal', 'roughness']);
});
test('custom requirements and duplicate aliases', () => {
  assert.equal(run('maps', ['wood_AO.png'], '--require', 'ao').code, 0);
  const r = run('maps', ['wood_AO.png', 'wood_ambient_occlusion.jpg'], '--require', 'ao');
  assert.equal(r.results[0].duplicates.length, 1);
  assert.equal(r.code, 1);
});
test('empty folder and invalid options', () => {
  assert.equal(run('maps', []).code, 1);
  assert.equal(run('maps', [], '--require', 'typo').code, 2);
  assert.equal(run('frames', [], '--range', '5:1').code, 2);
});
