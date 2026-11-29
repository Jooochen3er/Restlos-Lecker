#!/usr/bin/env node
// Bündelt data/plan.json und alle Wochen zu data/bundle.json – die App lädt dann nur noch eine Datei.
// Aufruf: node scripts/build-data.mjs   (läuft auch automatisch per GitHub Action)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function buildBundle() {
  const plan = JSON.parse(readFileSync(join(root, 'data/plan.json'), 'utf8'));
  const weeks = plan.weeks.map(id => JSON.parse(readFileSync(join(root, 'data/weeks', `${id}.json`), 'utf8')));
  const body = JSON.stringify({ plan, weeks });
  const hash = createHash('sha1').update(body).digest('hex').slice(0, 10);
  return JSON.stringify({ hash, plan, weeks });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = join(root, 'data/bundle.json');
  const next = buildBundle();
  const prev = existsSync(out) ? readFileSync(out, 'utf8') : '';
  if (prev === next) {
    console.log('data/bundle.json ist aktuell');
  } else {
    writeFileSync(out, next);
    console.log(`data/bundle.json neu gebaut (${(next.length / 1024).toFixed(0)} KB)`);
  }
}
