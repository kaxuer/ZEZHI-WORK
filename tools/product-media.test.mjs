import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { syncProductMedia } from './product-media.mjs';

test('replaces stale Drive media and preserves non-media product files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-product-media-'));
  const source = path.join(root, 'source');
  const target = path.join(root, 'target');
  fs.mkdirSync(source);
  fs.mkdirSync(target);

  try {
    fs.writeFileSync(path.join(source, 'better.jpg'), 'new photo');
    fs.writeFileSync(path.join(source, 'replacement.mp4'), 'new video');
    fs.writeFileSync(path.join(target, 'poor.jpg'), 'old photo');
    fs.writeFileSync(path.join(target, 'poor.mp4'), 'old video');
    fs.writeFileSync(path.join(target, 'replacement.mp4'), 'old version');
    fs.writeFileSync(path.join(target, 'info.json'), '{"name_zh":"保留资料"}');
    fs.writeFileSync(path.join(target, 'notes.txt'), 'keep');

    assert.equal(syncProductMedia(source, target), true);
    assert.equal(fs.readFileSync(path.join(target, 'better.jpg'), 'utf8'), 'new photo');
    assert.equal(fs.readFileSync(path.join(target, 'replacement.mp4'), 'utf8'), 'new video');
    assert.equal(fs.existsSync(path.join(target, 'poor.jpg')), false);
    assert.equal(fs.existsSync(path.join(target, 'poor.mp4')), false);
    assert.equal(fs.readFileSync(path.join(target, 'info.json'), 'utf8'),
      '{"name_zh":"保留资料"}');
    assert.equal(fs.readFileSync(path.join(target, 'notes.txt'), 'utf8'), 'keep');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
