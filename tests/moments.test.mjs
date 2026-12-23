import test from 'node:test';
import assert from 'node:assert/strict';
import {
  limits, inlinePair, createMomentStore, LimitedPhotoError, momentKey, movieDuration, pickMoment, parseMoment, recoverMoment, selectionFor,
} from '../src/moments.js';

const still = { uri: 'file:///cache/still.HEIC', type: 'livePhoto', assetId: 'discard', exif: { example: 'unused' } };
const clip = { uri: 'file:///cache/pair.MOV', type: 'pairedVideo', duration: 2350 };
const video = { uri: 'file:///cache/clip.mp4', type: 'video', duration: 28_000 };
const photo = { ...still, pairedVideoAsset: clip };
const picked = asset => ({ canceled: false, assets: [asset] });
const pair = selectionFor('livePhoto', picked(photo));
const short = { kind: 'video', movie: video, still: null, duration: video.duration };

function fixture() {
  const files = new Map([[clip.uri, Buffer.from('synthetic video')], [still.uri, Buffer.from('synthetic still')],
    [video.uri, Buffer.from('short test clip')]]);
  const state = new Map([['@meow-pass/wallet-v1', 'wallet'], ['@meow-pass/mapkit-manual-e2-v1', 'map']]);
  const control = { copies: 0 };
  class Directory {
    constructor(root, name) { this.uri = root.uri + name + '/'; }
    create() {}
  }
  class File {
    constructor(root, name) {
      this.uri = name ? root.uri + name : root;
      this.name = this.uri.split('/').pop();
    }
    get exists() { return files.has(this.uri); }
    get size() { return files.get(this.uri)?.length; }
    async copy(dest) {
      control.copies++;
      files.set(dest.uri, Buffer.from(files.get(this.uri)));
      if (control.failCopy === control.copies) throw Error('disk');
      if (control.partial) files.set(dest.uri, Buffer.from([1]));
    }
    delete() {
      assert.match(this.uri, /\/meow-moments\//);
      if (control.failDelete) throw Error('locked');
      files.delete(this.uri);
    }
  }
  const storage = {
    async getItem(key) { return state.get(key) ?? null; },
    async setItem(key, value) { if (control.failWrite) throw Error('write'); state.set(key, value); },
    async removeItem(key) { if (control.failWrite) throw Error('write'); state.delete(key); },
  };
  const reopen = (dir = 'file:///docs/') => createMomentStore(storage,
    { File, Directory, Paths: { document: { uri: dir } } }, () => 321);
  return { files, state, control, reopen, store: reopen() };
}

test('picker requests original scene only; cancellation and permission failure never produce a selection', async () => {
  const options = [];
  const picker = {
    UIImagePickerPreferredAssetRepresentationMode: { Current: 'current' },
    launchImageLibraryAsync: async o => {
      options.push(o);
      return picked(o.mediaTypes[0] === 'livePhotos' ? photo : video);
    },
  };
  assert.deepEqual(await pickMoment(picker, 'livePhoto'), pair);
  await assert.rejects(pickMoment(picker, 'video'));
  assert.throws(() => selectionFor('video', picked(video)));
  assert.deepEqual(options.map(o => o.mediaTypes), [['livePhotos']]);
  assert(options.every(o => !o.exif && !o.base64 && !o.allowsEditing && !o.shouldDownloadFromNetwork));
  picker.launchImageLibraryAsync = async () => ({ canceled: true });
  assert.equal(await pickMoment(picker), null);
  picker.launchImageLibraryAsync = async () => { throw Error('permission'); };
  await assert.rejects(pickMoment(picker, 'livePhoto'), /permission/);
});

test('ordinary stills, malformed pairs, nonlocal URIs, wrong types and excessive duration rejected', () => {
  for (const item of [still, video, { ...photo, pairedVideoAsset: video },
    { ...photo, uri: 'file:///tmp/file.svg' }, { ...photo, uri: 'https://example.invalid/a.jpg' }]) {
    assert.throws(() => selectionFor('livePhoto', picked(item)));
  }
  for (const duration of [0, -1, NaN, undefined, Infinity, limits.durationMs + 1]) {
    assert.throws(() => selectionFor('livePhoto', picked({ ...photo, pairedVideoAsset: { ...clip, duration } })));
  }
  assert.equal(selectionFor('livePhoto', picked({ ...photo, pairedVideoAsset: { ...clip, duration: limits.durationMs } })).duration, limits.durationMs);
});

test('Expo live picker tolerates omitted type tags and distinguishes missing or mismatched resources', async () => {
  const nested = { ...clip, type: null };
  for (const type of [null, undefined, 'image', 'livePhoto']) {
    assert.deepEqual(selectionFor('livePhoto', picked({ ...photo, type, pairedVideoAsset: nested })), pair);
  }
  assert.throws(() => selectionFor('livePhoto', picked(still)), /LIVE/);
  assert.throws(() => selectionFor('livePhoto', picked({ ...photo, pairedVideoAsset: { ...clip, assetId: 'different' } })), /不匹配/);
  assert.throws(() => selectionFor('livePhoto', picked({ ...photo, uri: 'file:///cache/photo.bmp' })), /HEIC/);
  assert.throws(() => selectionFor('livePhoto', picked({ ...photo, pairedVideoAsset: { ...clip, uri: 'https:\/\/invalid/private.mov' } })), /本机配对/);
});

function box(name, data, extended = false) {
  const bytes = Buffer.alloc(extended ? 16 : 8);
  bytes.writeUInt32BE(extended ? 1 : bytes.length + data.length);
  bytes.write(name, 4);
  if (extended) bytes.writeUInt32BE(16 + data.length, 12);
  return Buffer.concat([bytes, data]);
}
function syntheticMovie(version, duration, scale = 1000) {
  const fields = Buffer.alloc(32);
  fields[0] = version;
  fields.writeUInt32BE(scale, version ? 20 : 12);
  fields.writeUInt32BE(duration, version ? 28 : 16);
  return Buffer.concat([box('mdat', Buffer.alloc(1024)), box('moov', box('mvhd', fields), true)]);
}
async function probe(buffer) {
  let closed = false;
  const file = { size: buffer.length, open(mode) {
    assert.equal(mode, 'read');
    return { async readBytes(n) {
      assert(n <= 32);
      assert(this.offset === 0 || this.offset >= 1032);
      return buffer.subarray(this.offset, this.offset + n);
    }, close() { closed = true; } };
  } };
  const result = await movieDuration(file, 'read');
  assert(closed);
  return result;
}
test('missing iOS duration reads only local MOV headers, handles both mvhd variants, fails closed', async () => {
  const picker = { UIImagePickerPreferredAssetRepresentationMode: { Current: 'current' },
    launchImageLibraryAsync: async () => picked({ ...photo, pairedVideoAsset: { ...clip, duration: null } }) };
  for (const version of [0, 1]) {
    const got = await pickMoment(picker, 'livePhoto', uri => {
      assert.equal(uri, clip.uri);
      return probe(syntheticMovie(version, 2350));
    });
    assert.deepEqual(got, pair);
  }
  for (const data of [Buffer.alloc(16), syntheticMovie(1, 3, 0), syntheticMovie(0, 1).subarray(0, -3)]) {
    await assert.rejects(pickMoment(picker, 'livePhoto', () => probe(data)), /时长/);
  }
  await assert.rejects(pickMoment(picker, 'livePhoto', () => probe(syntheticMovie(0, 60001))), /60 秒/);
  picker.launchImageLibraryAsync = async () => picked(still);
  await assert.rejects(pickMoment(picker, 'livePhoto', () => assert.fail()), /静态照片/);
});

test('still-only iOS picker offers explicit recovery, queries only the selected local ID and converts seconds', async () => {
  const calls = [];
  const picker = { UIImagePickerPreferredAssetRepresentationMode: { Current: 'current' },
    launchImageLibraryAsync: async () => picked({ ...still, type: 'image' }) };
  let selected;
  const reader = {
    getPermissionsAsync: async () => { calls.push('check'); return { granted: false, canAskAgain: true }; },
    requestPermissionsAsync: async writeOnly => { calls.push('allow'); assert.equal(writeOnly, false);
      return { granted: true, accessPrivileges: 'limited' }; },
    getAssetInfoAsync: async (id, options) => {
      calls.push(id);
      assert.deepEqual(options, { shouldDownloadFromNetwork: false });
      return { id, exif: { unused: 'ignore' }, location: { unused: 'ignore' },
        pairedVideoAsset: { id: 'temporary', uri: clip.uri, duration: 2.35, mediaType: 'pairedVideo' } };
    },
  };
  assert.equal(await pickMoment(picker, 'livePhoto', null, asset => { selected = asset; }), null);
  assert.deepEqual(selected, { uri: still.uri, assetId: still.assetId });
  assert.deepEqual(calls, []);
  assert.deepEqual(await recoverMoment(selected, reader), pair);
  assert.deepEqual(calls, ['check', 'allow', still.assetId]);
  const { store, state } = fixture();
  await store.commit(1, null, await recoverMoment(selected, reader));
  assert(!/ignore|discard|location|temporary/.test(state.get(momentKey(1))));
});

test('no silent permission escalation, substitution, download or fake pair when local recovery fails', async () => {
  const reader = { getPermissionsAsync: async () => ({ granted: false, canAskAgain: false }),
    requestPermissionsAsync: assert.fail, getAssetInfoAsync: assert.fail };
  await assert.rejects(recoverMoment(still, reader), /权限/);
  await assert.rejects(recoverMoment({ uri: still.uri }, reader), /标识/);
  reader.getPermissionsAsync = async () => ({ granted: true, accessPrivileges: 'limited' });
  reader.getAssetInfoAsync = async () => null;
  await assert.rejects(recoverMoment(still, reader), LimitedPhotoError);
  reader.getAssetInfoAsync = async () => ({ id: 'other' });
  await assert.rejects(recoverMoment(still, reader), /标识/);
  reader.getAssetInfoAsync = async id => ({ id, isNetworkAsset: true });
  await assert.rejects(recoverMoment(still, reader), /未下载/);
  reader.getAssetInfoAsync = async id => ({ id, mediaSubtypes: ['livePhoto'] });
  await assert.rejects(recoverMoment(still, reader), /配对片段/);
  reader.getAssetInfoAsync = async id => ({ id, pairedVideoAsset: { uri: clip.uri, mediaType: 'video' } });
  await assert.rejects(recoverMoment(still, reader), /未提供/);
  reader.getAssetInfoAsync = async id => ({ id, originalUri: still.uri,
    pairedVideoAsset: { uri: clip.uri, mediaType: 'pairedVideo' } });
  assert.deepEqual(await recoverMoment(still, reader, async () => 2350), pair);
});

test('live pair stores two unchanged synthetic resources, no EXIF fields/asset IDs/paths, and reopens after container move', async () => {
  const { files, state, reopen, store } = fixture();
  assert.equal(await store.load(1), null);
  await store.commit(1, null, pair);
  const record = await store.load(1);
  assert.equal(record.available, true);
  assert.equal(record.kind, 'livePhoto');
  assert(!/file:|cache|exif|assetId|discard/.test(state.get(momentKey(1))));
  for (const [ref, original] of [[record.movie, clip], [record.still, still]]) {
    const path = 'file:///docs/meow-moments/' + ref.name;
    assert.deepEqual(files.get(path), files.get(original.uri));
    files.set(path.replace('docs', 'moved'), files.get(path));
    files.delete(path);
  }
  assert.equal((await store.load(1)).available, false);
  assert.deepEqual(await reopen('file:///moved/').load(1), { ...record,
    stillUri: record.stillUri.replace('docs', 'moved'), movieUri: record.movieUri.replace('docs', 'moved') });
  assert.equal(state.get('@meow-pass/wallet-v1'), 'wallet');
  assert.equal(state.get('@meow-pass/mapkit-manual-e2-v1'), 'map');
});

test('replace only after a complete copy, stale revision and double saves are rejected', async () => {
  const { store, files } = fixture();
  const results = await Promise.allSettled([store.commit(4, null, pair), store.commit(4, null, short)]);
  assert.deepEqual(results.map(x => x.status), ['fulfilled', 'rejected']);
  const original = await store.load(4);
  await assert.rejects(store.commit(4, original.id, short));
  await store.commit(4, original.id, pair);
  const current = await store.load(4);
  assert.equal(current.kind, 'livePhoto');
  assert.notEqual(original.id, current.id);
  assert.equal(files.size, 5);
  await assert.rejects(store.commit(4, original.id, null));
  await store.commit(4, current.id, null);
  assert.equal(files.size, 3);
  assert.equal(await store.load(4), null);
});

test('failed, truncated or partially copied pair and storage write failures preserve earlier pair', async () => {
  for (const mode of [{ failCopy: 4 }, { partial: true }, { failWrite: true }]) {
    const { files, state, store, control } = fixture();
    await store.commit(2, null, pair);
    const original = await store.load(2);
    const baseline = new Map(files), raw = state.get(momentKey(2));
    Object.assign(control, mode);
    await assert.rejects(store.commit(2, original.id, pair));
    assert.deepEqual(files, baseline);
    assert.equal(state.get(momentKey(2)), raw);
    assert.deepEqual(await store.load(2), original);
    if (mode.failWrite) await assert.rejects(store.commit(2, original.id, null));
    assert.deepEqual(files, baseline);
  }
});

test('oversized input, collision and corrupted or future schema cannot overwrite or escape the folder', async () => {
  const { files, state, control, store } = fixture();
  files.set(clip.uri, { length: limits.bytes });
  await assert.rejects(store.commit(1, null, pair));
  assert.equal(control.copies, 0);
  files.set(clip.uri, Buffer.from('restored'));
  await store.commit(1, null, pair);
  const record = JSON.parse(state.get(momentKey(1)));
  const initial = new Map(files);
  for (const damaged of [{ ...record, version: 2 }, { ...record, number: 2 },
    { ...record, movie: { ...record.movie, name: '../other.mp4' } }, { ...record, id: -1 }]) {
    state.set(momentKey(1), JSON.stringify(damaged));
    await assert.rejects(store.commit(1, record.id, null));
    assert.deepEqual(files, initial);
  }
  assert.throws(() => parseMoment(1, 'bad data'));
  const fresh = fixture();
  fresh.files.set('file:///docs/meow-moments/1-321.mov', Buffer.from([42]));
  await assert.rejects(fresh.store.commit(1, null, pair));
  assert.equal(fresh.control.copies, 0);
});

test('inline playback is limited to settled visible backs and passes only paired basenames', async () => {
  const { store } = fixture();
  await store.commit(3, null, pair);
  const record = await store.load(3);
  const showing = { settled: true, reduced: false, active: true, pending: null };
  assert.deepEqual(JSON.parse(inlinePair(record, showing)), ['3-321.heic', '3-321.mov']);
  for (const change of [{ settled: false }, { reduced: true }, { pending: pair }, { active: false }]) {
    assert.equal(inlinePair(record, { ...showing, ...change }), null);
  }
  assert.equal(inlinePair(null, showing), null);
  assert.equal(inlinePair({ ...record, kind: 'video' }, showing), null);
});

test('old video remains byte-for-byte untouched after add, reload, replace and remove on same card', async () => {
  const { files, state, store, reopen } = fixture();
  const key = momentKey(1);
  const legacy = JSON.stringify({ number: 1, version: 1, kind: 'video', id: 321, duration: 2300,
    still: null, movie: { name: '1-321.mov', bytes: 3 } });
  const path = 'file:///docs/meow-moments/1-321.mov';
  state.set(key, legacy);
  files.set(path, Buffer.from('old'));
  assert.equal(await store.load(1), null);
  await store.commit(1, null, pair);
  const current = await reopen().load(1);
  assert(current.available && current.id > 321);
  await store.commit(1, current.id, pair);
  await store.commit(1, (await store.load(1)).id, null);
  assert.equal(await reopen().load(1), null);
  assert.equal(state.get(key), legacy);
  assert.equal(files.get(path).toString(), 'old');
  assert.equal(files.size, 4);
});

test('missing motion resource keeps static image, missing still returns the original story', async () => {
  const { files, store } = fixture();
  await store.commit(1, null, pair);
  const record = await store.load(1);
  files.delete('file:///docs/meow-moments/' + record.movie.name);
  const staticOnly = await store.load(1);
  assert.equal(staticOnly.available, false);
  assert.equal(staticOnly.stillUri, record.stillUri);
  files.delete(record.stillUri);
  assert.equal((await store.load(1)).stillUri, null);
});

test('incomplete cleanup reported without damaging a new attachment', async () => {
  const { store, control } = fixture();
  await store.commit(1, null, pair);
  control.failDelete = true;
  const { cleaned } = await store.commit(1, 321, pair);
  assert.equal(cleaned, false);
  assert.equal((await store.load(1)).available, true);
});
