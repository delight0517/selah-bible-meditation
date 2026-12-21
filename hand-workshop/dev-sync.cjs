#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const entries = [
  'baseline.js', 'one-euro.js', 'engine.js', 'training-score.js', 'learned-runtime.js',
  'mediapipe-worker.py', 'landmark-metrics.py', 'temporal-learning.py',
  'export-learned-model.py', 'predict-gesture-video.py', 'prepare-training.py',
  'replay-video.py', 'replay.cjs', 'training-evaluate.cjs', 'requirements.lock',
  'open-source-manifest.json', 'modules/decision-card.html', 'modules/gesture-detector.js',
  'vendor/MediaPipe-LICENSE.txt', 'vendor/OneEuroFilter.js', 'vendor/gesture_recognizer.task',
];

function sync(target, check = false) {
  const mismatches = [];
  for (const relative of entries) {
    const source = path.join(root, relative);
    const destination = path.join(target, relative);
    if (!fs.existsSync(source)) throw new Error(`missing canonical source: ${relative}`);
    if (check) {
      if (!fs.existsSync(destination) || !fs.readFileSync(source).equals(fs.readFileSync(destination))) mismatches.push(relative);
      continue;
    }
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    if (fs.existsSync(destination) && fs.readFileSync(source).equals(fs.readFileSync(destination))) continue;
    const temporary = `${destination}.${process.pid}.tmp`;
    try {
      fs.copyFileSync(source, temporary);
      fs.renameSync(temporary, destination);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }
  return mismatches;
}

function run() {
  const args = process.argv.slice(2);
  const targetIndex = args.indexOf('--target');
  const targetArg = targetIndex >= 0 ? args[targetIndex + 1] : process.env.SELAH_HAND_WORKSHOP_DATA_DIR;
  const target = targetArg ? path.resolve(targetArg) : '';
  if (!target || !fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    console.error('Usage: dev-sync.cjs --target EXISTING_HAND_WORKSHOP_DATA_DIR [--check] [--watch]');
    process.exit(2);
  }
  const check = args.includes('--check');
  const watch = args.includes('--watch');
  try {
    const mismatches = sync(target, check);
    if (check && mismatches.length) {
      console.error(`out of sync: ${mismatches.join(', ')}`);
      process.exit(1);
    }
    console.log(`${check ? 'in sync' : 'synced'} ${entries.length} source files`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  if (watch) {
    let timer;
    const watchers = ['.', 'modules', 'vendor'].map((relative) => fs.watch(path.join(root, relative), (_event, name) => {
      if (!name) return;
      const changed = path.relative(root, path.join(root, relative, name.toString()));
      if (!entries.includes(changed)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          sync(target);
          console.log(`applied ${changed}`);
        } catch (error) {
          console.error(`sync failed for ${changed}: ${error.message}`);
        }
      }, 80);
    }));
    const close = () => { clearTimeout(timer); watchers.forEach((watcher) => watcher.close()); };
    process.on('SIGINT', close);
    process.on('SIGTERM', close);
    console.log(`watching canonical Hand Workshop modules for ${target}`);
  }
}

if (require.main === module) run();
module.exports = { entries, sync };
