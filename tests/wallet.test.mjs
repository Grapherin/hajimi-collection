import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createWallet, localDate, localTime, ticketNumber, validEncounter } from '../src/wallet.js';
import { catCards, catGroups, timeline } from '../src/collection.js';
import { slotRoll } from '../src/slotOrder.js';
import { createPhotos, supportsCutout, supportsTransparency } from '../src/photos.js';
import { frameStyle, originalFrame, validFrame } from '../src/framing.js';

const png = readFileSync(new URL('../assets/meow/paw.png', import.meta.url));
const jpeg = readFileSync(new URL('../assets/meow/orbit.jpg', import.meta.url));
const original = 'file:///cache/input.png';
const draft = { date: '2026-12-19', name: '  小黄  ', place: '巷口 ', note: ' 走了两步又回头。 ' };

function setup({ automatic = false } = {}) {
  const files = new Map([[original, png]]);
  const state = { json: null, closes: 0, writes: 0 };
  const storage = {
    async getItem() { return state.json; },
    async setItem(key, value) {
      state.writes++;
      if (state.failWrite) throw new Error('write');
      state.json = value;
    },
  };
  class Directory {
    constructor(parent, name) { this.uri = parent.uri + name + '/'; }
    create(options) { assert.equal(options.idempotent, true); }
  }
  class File {
    static async pickFileAsync({ mimeTypes }) {
      assert.deepEqual(mimeTypes, ['image/png']);
      return state.cancel ? { canceled: true } : { result: new File(original) };
    }
    constructor(parent, name) { this.uri = name ? parent.uri + name : parent; }
    get exists() { return files.has(this.uri); }
    get size() { return files.get(this.uri)?.length ?? 0; }
    async bytes() { return files.get(this.uri); }
    open(mode) {
      assert.equal(mode, 'r');
      const bytes = files.get(this.uri);
      return {
        offset: 0,
        async readBytes(n) {
          const start = this.offset;
          this.offset += n;
          return bytes.subarray(start, this.offset);
        },
        close() { state.closes++; },
      };
    }
    async copy(to) {
      await Promise.resolve();
      if (!this.exists) throw new Error('missing');
      files.set(to.uri, state.partial ? png.subarray(0, 15) : files.get(this.uri));
      if (state.failCopy) throw new Error('copy');
    }
    delete() { files.delete(this.uri); }
  }
  const fs = {
    Directory, File, Paths: { document: { uri: 'file:///documents/' }, cache: { uri: 'file:///cache/' } },
    FileMode: { ReadOnly: 'r' },
  };
  const picker = {
    UIImagePickerPreferredAssetRepresentationMode: { Current: 'current' },
    async requestCameraPermissionsAsync() { return { granted: !state.denied, canAskAgain: false }; },
    async launchCameraAsync() { state.cameraOpened = true; return { assets: [{ uri: original }] }; },
    async launchImageLibraryAsync(options) {
      assert.equal(options.preferredAssetRepresentationMode, 'current');
      assert.equal(options.quality, 1);
      assert.equal(options.allowsEditing, false);
      return state.cancel ? { canceled: true } : { assets: [{ uri: original }] };
    },
  };
  const native = {
    isAvailable: () => true,
    async extract(uri) { assert.equal(uri, original); return state.results; },
  };
  const photos = createPhotos(picker, fs, automatic ? native : null);
  return { state, files, fs, photos, storage, picker, wallet: createWallet(storage, fs) };
}

test('zero-padded ticket IDs and local calendar dates', () => {
  assert.equal(localDate(new Date(2026, 0, 2, 0, 3)), '2026-01-02');
  assert.equal(ticketNumber(1), '000001');
  assert.equal(ticketNumber(1000000), '1000000');
});

test('one confirmed profile keeps independent local encounters, legacy records and reversible corrections', async () => {
  const { wallet, files, state } = setup();
  assert.equal(localTime(new Date(2026, 11, 18, 8, 6)), '08:06');
  for (const [date, time] of [['2026-02-29', '12:00'], ['2026-12-21', '24:00'], ['2026-11-31', '08:70']]) {
    assert(!validEncounter(date, time));
    await assert.rejects(wallet.save([], { ...draft, date, time }, original));
  }
  let rows = await wallet.save([], { ...draft, date:'2026-12-18', time:'08:15' }, original);
  rows = await wallet.save(rows, { ...draft, catId:1, date:'2026-12-21', time:'17:40', place:'小巷' }, original);
  rows = await wallet.save(rows, { ...draft, catId:1, date:'2026-12-21', time:'09:30' }, original);
  rows = await wallet.save(rows, draft, original);
  assert.equal(rows[0].time, undefined);
  const old = await wallet.load();
  assert.deepEqual(catCards(old).map(t=>t.number), [4,1]);
  assert.deepEqual(timeline(catGroups(old).get(1)).map(t=>t.number), [2,3,1]);
  assert.deepEqual(slotRoll(old, JSON.stringify({version:1,slots:[2,1,null,3,4]})).cards.map(t=>t?.number),[1,undefined,4]);
  const before=Array.from(files.keys());
  state.failWrite=true;
  await assert.rejects(wallet.toggleLink(old,2));
  assert.deepEqual(await wallet.load(),old);
  state.failWrite=false;
  await wallet.toggleLink(old,2);
  assert.deepEqual(catCards(await wallet.load()).map(t=>t.number),[4,2,1]);
  await assert.rejects(wallet.toggleLink(old,2));
  await wallet.toggleLink(await wallet.load(),2);
  assert.deepEqual(await wallet.load(),old);
  assert.deepEqual(Array.from(files.keys()),before);
});

test('framing uses the same relative position at every size and rejects out-of-range values', () => {
  assert.deepEqual(frameStyle(), {
    position: 'absolute', left: '4.5%', top: '5.5%', width: '91%', height: '89%',
  });
  const adjusted = { zoom: 130, x: -10, y: 0 };
  assert.deepEqual(frameStyle(adjusted), {
    position: 'absolute', left: '-19.15%', top: '-7.85%', width: '118.3%', height: '115.7%',
  });
  assert.ok(validFrame(adjusted));
  for (const patch of [{ zoom: 99 }, { zoom: 201 }, { x: -31 }, { y: 31 }, { x: NaN }]) {
    assert.equal(validFrame({ ...originalFrame, ...patch }), false);
  }
});

test('framing persists without altering the imported bytes or older tickets', async () => {
  const { wallet, files } = setup();
  const first = await wallet.save([], draft, original);
  const frame = { zoom: 130, x: -10, y: 0 };
  await wallet.save(first, { ...draft, frame }, original);
  const [adjusted, previous] = await wallet.load();
  assert.deepEqual(adjusted.frame, frame);
  assert.equal(previous.frame, undefined);
  assert.deepEqual(files.get(wallet.uriFor(adjusted)), png);
  assert.equal(files.get(original), png);
});

test('PNG import via both pickers, no native module or broad library permission', async () => {
  const { photos, state } = setup();
  assert.equal(photos.automatic, false);
  for (const mode of ['png', 'file']) {
    const picked = await photos.pick(mode);
    assert.equal(picked.generated, false);
    assert.deepEqual(picked.uris, [original]);
    assert.deepEqual(picked.crop, [96, 96, 0, 4, 96, 85]);
  }
  assert.equal(state.closes, 2);
  await assert.rejects(photos.pick('photo'), /不支持自动抠图/);
});

test('native PNG bounds are optional and persist independently of Vision availability', async () => {
  const { fs, picker, wallet, files } = setup();
  const crop = [96, 96, 0, 4, 96, 85];
  const photos = createPhotos(picker, fs, { async pngBounds(uri) {
    assert.equal(uri, original);
    return crop;
  } });
  assert.equal(photos.automatic, false);
  const selected = await photos.pick('file');
  assert.deepEqual(selected.crop, crop);
  await wallet.save([], { ...draft, crop: selected.crop }, selected.uris[0]);
  const [restored] = await wallet.load();
  assert.deepEqual(restored.crop, crop);
  assert.deepEqual(files.get(wallet.uriFor(restored)), png);
});

test('failed, empty or invalid native bounds keep the original available for review', async () => {
  const { fs, picker, files } = setup();
  for (const pngBounds of [async () => { throw Error('trim'); }, async () => [], async () => [96,96,-1,0,1,1]]) {
    const photos = createPhotos(picker, fs, { pngBounds });
    const selected = await photos.pick('file');
    assert.deepEqual(selected, { generated: false, uris: [original] });
    photos.release(selected);
    assert.deepEqual(files.get(original), png);
  }
});

test('unsupported device or unavailable bridge still offers the import flow', () => {
  assert.equal(supportsCutout({ extract() {}, isAvailable: () => false }), false);
  assert.equal(supportsCutout({ extract() {}, isAvailable() { throw new Error('bridge'); } }), false);
});

test('rejects a JPEG even if renamed .png and closes file handles', async () => {
  const { photos, files, state } = setup();
  files.set(original, jpeg);
  await assert.rejects(photos.pick('png'), /透明 PNG/);
  files.set(original, png.subarray(0, 15));
  await assert.rejects(photos.pick('file'), /透明 PNG/);
  assert.equal(state.closes, 2);
});

test('checks PNG color type and palette transparency before image data', async () => {
  const { fs, files } = setup();
  const header = Buffer.from(png.subarray(0, 33));
  header[25] = 2;
  const file = new fs.File(original);
  files.set(original, Buffer.concat([header, Buffer.from('0000000049444154', 'hex')]));
  assert.equal(await supportsTransparency(file, 'r'), false);
  header[25] = 3;
  files.set(original, Buffer.concat([header, Buffer.from('0000000174524e5300', 'hex')]));
  assert.equal(await supportsTransparency(file, 'r'), true);
});

test('cancellation and denied camera leave the wallet untouched', async () => {
  const { state, photos } = setup({ automatic: true });
  state.cancel = true;
  state.denied = true;
  for (const mode of ['png', 'file', 'photo']) assert.equal(await photos.pick(mode), null);
  await assert.rejects(photos.pick('camera'), /相机权限/);
  assert.equal(state.cameraOpened, undefined);
  assert.equal(state.writes, 0);
});

test('no Vision result never falls back to the unprocessed original', async () => {
  const { state, photos } = setup({ automatic: true });
  for (const results of [[], [original], ['https://invalid.example/subject.png']]) {
    state.results = results;
    await assert.rejects(photos.pick('camera', () => {}), /没有分离出主体/);
  }
});

test('only selected mock subject is copied, temporary cutouts released, original preserved', async () => {
  const { state, photos, files, wallet } = setup({ automatic: true });
  state.results = ['file:///cache/meow-a.png', 'file:///cache/meow-b.png'];
  files.set(state.results[0], Buffer.from('unselected'));
  files.set(state.results[1], png);
  const selected = await photos.pick('photo', () => {});
  const [ticket] = await wallet.save([], draft, selected.uris[1]);
  photos.release(selected);
  assert.deepEqual([...files.keys()], [original, wallet.uriFor(ticket)]);
  assert.deepEqual(files.get(wallet.uriFor(ticket)), png);
});

test('wallet persists newest first, writes metadata only, resolves relocated iOS directory', async () => {
  const { wallet, state, storage, fs, files } = setup();
  assert.deepEqual(await wallet.load(), []);
  const first = await wallet.save([], draft, original);
  const second = await wallet.save(first, { ...draft, name: '白白', note: '' }, original);
  assert.deepEqual(await wallet.load(), second);
  assert.deepEqual(second.map((t) => [t.number, t.name]), [[2, '白白'], [1, '小黄']]);
  assert.equal(second[1].note, '走了两步又回头。');
  assert.doesNotMatch(state.json, /file:|cache|base64/);
  files.delete(original);
  assert.ok(files.has(wallet.uriFor(first[0])));
  fs.Paths.document = { uri: 'file:///new-container/' };
  const reopened = createWallet(storage, fs);
  assert.equal(reopened.uriFor((await reopened.load())[0]), 'file:///new-container/meow-pass/' + second[0].photo);
});

for (const failure of ['partial', 'failCopy', 'failWrite']) {
  test(failure + ' rolls back only the new copy and permits retry', async () => {
    const { state, wallet, files } = setup();
    const existing = await wallet.save([], draft, original);
    const oldFiles = [...files.keys()];
    state[failure] = true;
    await assert.rejects(wallet.save(existing, draft, original));
    assert.deepEqual([...files.keys()], oldFiles);
    assert.deepEqual(await wallet.load(), existing);
    state[failure] = false;
    assert.equal((await wallet.save(existing, draft, original))[0].number, 2);
  });
}

test('associations survive a reload and cannot point at unrelated or missing roots', async () => {
  const { wallet, state } = setup();
  const first = await wallet.save([], draft, original);
  const old = JSON.parse(state.json);
  delete old[0].portrait;
  state.json = JSON.stringify(old);
  const legacy = await wallet.load();
  const next = await wallet.save(legacy, { ...draft, catId: first[0].number }, original);
  assert.equal(next[1].portrait, undefined);
  assert.equal(next[0].portrait, true);
  assert.equal((await wallet.load())[0].catId, 1);
  for (const catId of [0, 2, 3, '1']) {
    await assert.rejects(wallet.save(next, { ...draft, catId }, original), /Unknown cat/);
  }
  assert.equal(state.writes, 2);
  assert.deepEqual(await wallet.load(), next);
});

test('unreadable metadata or a path outside the wallet fails closed', async () => {
  const { wallet, state } = setup();
  for (const bad of ['{', '{}', JSON.stringify([{ ...draft, number: 1, photo: '../x.png' }])]) {
    state.json = bad;
    await assert.rejects(wallet.load());
    assert.equal(state.json, bad);
  }
  await assert.rejects(wallet.save([], draft, 'https://invalid.example/x.png'));
  assert.equal(state.writes, 0);
});
