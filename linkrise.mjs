#!/usr/bin/env node
// LinkRise / production checks. No files are modified.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const usage = `LinkRise | Node.js 20+
  node linkrise.mjs frames DIR [--range FIRST:LAST] [--json]
  node linkrise.mjs maps DIR [--require color,normal,roughness] [--json]`;

const aliases = {
  color: ['basecolor', 'albedo', 'diffuse', 'color'],
  normal: ['normal', 'normalgl', 'normaldx', 'nrm'],
  roughness: ['roughness', 'rough'],
  metallic: ['metallic', 'metalness', 'metal'],
  ao: ['ao', 'ambientocclusion'],
  height: ['height', 'displacement', 'disp'],
  opacity: ['opacity', 'alpha'],
  emission: ['emission', 'emissive']
};

function options(args, mode) {
  if (!['frames', 'maps'].includes(mode)) throw Error(usage);
  const opts = { require: ['color', 'normal', 'roughness'] };
  const seen = new Set();
  while (args.length) {
    const key = args.shift();
    if (seen.has(key)) throw Error('Repeated option: ' + key);
    seen.add(key);
    if (key === '--json') opts.json = true;
    else if (mode === 'frames' && key === '--range') {
      const value = args.shift() || '';
      const [first, last] = value.split(':').map(Number);
      if (!/^\d+:\d+$/.test(value) || last < first || !Number.isSafeInteger(last))
        throw Error('Expected an ascending range such as 1:250');
      opts.range = [first, last];
    } else if (mode === 'maps' && key === '--require') {
      opts.require = [...new Set((args.shift() || '').toLowerCase().split(','))];
      if (!opts.require.every(k => Object.hasOwn(aliases, k)))
        throw Error('Choose maps from ' + Object.keys(aliases).join(', '));
    } else throw Error('Unknown option: ' + key);
  }
  return opts;
}

// Record intervals between existing frames without expanding large ranges.
function gaps(numbers, [first, last]) {
  let cursor = first;
  const missing = [];
  function add(a, b) {
    if (a <= b) missing.push(a === b ? String(a) : a + '-' + b);
  }
  for (const n of numbers) {
    if (n < first || n > last) continue;
    add(cursor, n - 1);
    cursor = n + 1;
  }
  add(cursor, last);
  return missing;
}

function identify(file, mode) {
  const dot = file.lastIndexOf('.');
  const stem = file.slice(0, dot);
  const ext = file.slice(dot).toLowerCase();
  if (mode === 'frames') {
    const match = stem.match(/^(.*?)(\d+)$/);
    if (!match) return;
    const n = Number(match[2]);
    if (!Number.isSafeInteger(n)) throw Error('Frame number too large: ' + file);
    return [match[1] + '#' + ext, n];
  }
  const match = stem.match(/^(.+?)[._ -]+([a-zA-Z]+(?:[ _-](?:color|occlusion|gl|dx))?)(?:[._ -](1\d{3}))?$/i);
  if (!match) return;
  const suffix = match[2].toLowerCase().replace(/[ _-]/g, '');
  const key = Object.keys(aliases).find(k => aliases[k].includes(suffix));
  if (key) return [match[1] + (match[3] ? '.' + match[3] : ''), key];
}

function scan(dir, mode, opts) {
  const groups = new Map();
  const ignored = [];
  const files = readdirSync(dir, { withFileTypes: true })
    .filter(f => f.isFile() && /\.(png|exr|jpe?g|tiff?|tga|bmp|webp|hdr|dpx)$/i.test(f.name))
    .map(f => f.name).sort();
  for (const file of files) {
    const id = identify(file, mode);
    if (!id) {
      ignored.push(file);
      continue;
    }
    const [name, key] = id;
    if (!groups.has(name)) groups.set(name, new Map());
    const slots = groups.get(name);
    if (!slots.has(key)) slots.set(key, []);
    slots.get(key).push({ file, empty: statSync(join(dir, file)).size === 0 });
  }
  const results = [];
  for (const [name, slots] of groups) {
    const empty = [], duplicates = [], present = [];
    for (const [key, entries] of slots) {
      if (entries.length > 1) duplicates.push(entries.map(e => e.file));
      empty.push(...entries.filter(e => e.empty).map(e => e.file));
      if (entries.some(e => !e.empty)) present.push(key);
    }
    let range, missing;
    if (mode === 'frames') {
      const all = [...slots.keys()].sort((a, b) => a - b);
      range = opts.range || [all[0], all.at(-1)];
      missing = gaps(present.sort((a, b) => a - b), range);
    } else missing = opts.require.filter(k => !present.includes(k));
    const ok = !missing.length && !duplicates.length && !empty.length;
    results.push({ name, range, missing, empty, duplicates, ok });
  }
  results.sort((a, b) => a.name.localeCompare(b.name));
  return { mode, ignored, results, ok: results.length > 0 && results.every(r => r.ok) };
}

function print(report) {
  if (!report.results.length) console.log('No matching groups found.');
  for (const r of report.results) {
    console.log(r.ok ? 'PASS' : 'FAIL', JSON.stringify(r.name), r.range?.join(':') || '');
    if (r.missing.length) console.log('  Missing or empty:', r.missing.join(', '));
    if (r.empty.length) console.log('  Empty files:', JSON.stringify(r.empty));
    for (const files of r.duplicates) console.log('  Duplicates:', JSON.stringify(files));
  }
  if (report.ignored.length) console.log('Unrecognized images:', JSON.stringify(report.ignored));
}

const [mode, dir, ...args] = process.argv.slice(2);
try {
  if (mode === '--help') console.log(usage);
  else {
    if (!dir || dir.startsWith('--')) throw Error(usage);
    const opts = options(args, mode);
    const report = scan(dir, mode, opts);
    if (opts.json) console.log(JSON.stringify(report, null, 2));
    else print(report);
    process.exitCode = report.ok ? 0 : 1;
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 2;
}
