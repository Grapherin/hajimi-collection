// Independent of wallet-v1 and manual map pins. Only the original resources
// are copied; no frames go through Vision, the PNG pipeline or a network API.
export const limits = { durationMs: 60_000, bytes: 100 * 1024 * 1024 };
export class MomentError extends Error {}
const live = 'livePhoto';
const movieExtensions = ['mov', 'mp4', 'm4v'];
const stillExtensions = ['jpg', 'jpeg', 'heic', 'heif'];
const bad = (message = '实况记录无法校验，原来的卡背已保留。') => { throw new MomentError(message); };

function pickedFile(asset, extensions) {
  const movie = extensions === movieExtensions;
  const uri = asset?.uri;
  if (typeof uri !== 'string' || !/^file:\/\/\/[^?#]+$/i.test(uri)) {
    bad('无法读取本机' + (movie ? '配对视频' : '原图') + '。请在「照片」中下载完整实况后重试。');
  }
  const ext = uri.split('/').pop().split('.').pop().toLowerCase();
  if (!extensions.includes(ext)) bad(movie ? '配对视频格式不支持，请选择 iPhone 拍摄的实况原片。' :
    '实况原图需要 HEIC 或 JPEG 格式，请选择未经转换的原片。');
  return { uri, ext };
}

function resources(asset) {
  // ImagePicker's type fields are optional. The nested resource is required
  // even when filtering for livePhotos. Never infer a pair from nearby files.
  const clip = asset?.pairedVideoAsset;
  if (!clip?.uri) bad('相册只返回了静态照片。请在「照片」中确认有 LIVE 标记，能按住播放并已下载原片，再重新选择。');
  if ((asset.type != null && ![live, 'image'].includes(asset.type)) ||
      (clip.type != null && clip.type !== 'pairedVideo') ||
      (asset.assetId && clip.assetId && asset.assetId !== clip.assetId)) {
    bad('原图和实况片段不匹配，请从「实况照片」相簿重新选择。');
  }
  return { movie: pickedFile(clip, movieExtensions), still: pickedFile(asset, stillExtensions) };
}

function selection(pair, duration) {
  if (!Number.isFinite(duration) || duration <= 0) bad('无法读取实况片段时长，请先在「照片」中确认原片能播放。');
  if (duration > limits.durationMs) bad('请选择不超过 60 秒的实况照片。');
  return { kind: live, duration: Math.ceil(duration), ...pair };
}

export function selectionFor(kind, result) {
  if (result?.canceled) return null;
  if (kind !== live) bad();
  const asset = result?.assets?.[0];
  return selection(resources(asset), asset.pairedVideoAsset.duration);
}

// AVAsset can omit duration. Read only bounded ISO BMFF box headers and
// moov/mvhd from the selected local file. Skip mdat, EXIF and GPS entirely.
export async function movieDuration(file, readOnly) {
  const size = file.size;
  if (!Number.isSafeInteger(size) || size < 8) return null;
  if (size > limits.bytes) bad('实况照片超过 100 MB，请重新选择。');
  const handle = file.open(readOnly);
  async function read(offset, length) {
    handle.offset = offset;
    const bytes = await handle.readBytes(length);
    if (bytes.length !== length) bad('实况片段读取不完整，请重新选择本机原片。');
    return new DataView(bytes.buffer, bytes.byteOffset, length);
  }
  const wide = (b, i) => b.getUint32(i) * 4294967296 + b.getUint32(i + 4);
  async function find(start, end, target) {
    for (let pos = start, n = 0; pos + 8 <= end && n < 64; n++) {
      const header = await read(pos, 8);
      const short = header.getUint32(0);
      const body = pos + (short === 1 ? 16 : 8);
      if (body > end) return null;
      const length = short === 1 ? wide(await read(pos + 8, 8), 0) : short || end - pos;
      if (length < body - pos || length > end - pos) return null;
      if (header.getUint32(4) === target) return [body, pos + length];
      pos += length;
    }
    return null;
  }
  try {
    const moov = await find(0, size, 0x6d6f6f76);
    const box = moov && await find(...moov, 0x6d766864);
    if (!box || box[1] - box[0] < 20) return null;
    const data = await read(box[0], Math.min(32, box[1] - box[0]));
    const version = data.getUint8(0);
    if (version > 1 || (version && data.byteLength < 32)) return null;
    const scale = data.getUint32(version ? 20 : 12);
    const ticks = version ? wide(data, 24) : data.getUint32(16);
    return scale && Number.isSafeInteger(ticks) ? ticks / scale * 1000 : null;
  } finally {
    handle.close();
  }
}

// Called only after an explicit second action on a still-only picker result.
// The optional library adapter queries one local ID, never enumerates photos.
export async function recoverMoment(asset, library, readDuration) {
  const id = asset?.assetId;
  if (typeof id !== 'string' || !id.trim()) bad('系统没有返回照片标识，请从本机「实况照片」相簿重新选择。');
  const still = pickedFile(asset, stillExtensions);
  let permission = await library.getPermissionsAsync(false);
  if (!permission?.granted && permission?.canAskAgain) {
    permission = await library.requestPermissionsAsync(false);
  }
  if (!permission?.granted || permission.accessPrivileges === 'none') {
    bad('未获得这张照片的读取权限。可在系统设置中仅允许访问所选照片，原卡背已保留。');
  }
  const info = await library.getAssetInfoAsync(id, { shouldDownloadFromNetwork: false });
  if (!info && permission.accessPrivileges === 'limited') {
    throw new LimitedPhotoError('当前允许访问的照片中没有这一张。请将同一张实况加入允许范围后重选。');
  }
  if (!info || info.id !== id) bad('无法核对所选照片的标识，未更改卡背。请重新选择。');
  const clip = info.pairedVideoAsset;
  if (clip?.mediaType !== 'pairedVideo' || !clip.uri) {
    if (info.isNetworkAsset) bad('原片尚未下载。请先在系统「照片」中打开这张实况并完整播放。');
    bad(info.mediaSubtypes?.includes('livePhoto') ? '系统确认这是实况，但本机没有读到配对片段。请下载原片后重试。' :
      '系统未提供实况片段，请选取能在「照片」中按住播放的 LIVE 原片。');
  }
  // Expo MediaLibrary supplies seconds and a separate temporary ID for the
  // clip. Discard both IDs and any other Photos metadata before preview.
  const movie = pickedFile(clip, movieExtensions);
  const duration = Number.isFinite(clip.duration) && clip.duration > 0
    ? clip.duration * 1000 : await readDuration(movie.uri);
  return selection({ still: info.originalUri ? pickedFile({ uri: info.originalUri }, stillExtensions) : still, movie }, duration);
}

export class LimitedPhotoError extends MomentError {}

export async function pickMoment(picker, kind = live, readDuration, onMissingPair) {
  if (kind !== live) bad();
  const result = await picker.launchImageLibraryAsync({
    mediaTypes: ['livePhotos'],
    allowsEditing: false, allowsMultipleSelection: false, quality: 1,
    preferredAssetRepresentationMode: picker.UIImagePickerPreferredAssetRepresentationMode.Current,
    exif: false, base64: false, shouldDownloadFromNetwork: false,
  });
  const asset = result?.assets?.[0];
  if (!result?.canceled && !asset?.pairedVideoAsset?.uri && asset?.uri && onMissingPair &&
      (asset.type == null || asset.type === live || asset.type === 'image')) {
    const { uri } = pickedFile(asset, stillExtensions);
    onMissingPair({ uri, assetId: asset.assetId });
    return null;
  }
  const duration = asset?.pairedVideoAsset?.duration;
  if (!result?.canceled && readDuration && (!Number.isFinite(duration) || duration <= 0)) {
    const pair = resources(asset);
    return selection(pair, await readDuration(pair.movie.uri));
  }
  return selectionFor(kind, result);
}

export function momentKey(number) {
  if (!Number.isSafeInteger(number) || number < 1) bad();
  return '@meow-pass/moment-v1/' + number;
}

// Persist only names generated in our private directory. Never let a corrupt
// record target an imported original, another ticket, a map or a remote URL.
export function parseMoment(number, raw) {
  if (raw === null) return null;
  const v = JSON.parse(raw);
  if (v?.version !== 1 || v.number !== number || ![live, 'video'].includes(v.kind) ||
      !Number.isSafeInteger(v.duration) || v.duration < 1 || v.duration > limits.durationMs ||
      !Number.isSafeInteger(v.id) || v.id < 1 || Object.keys(v).length !== 7) bad();
  function check(ref, extensions) {
    if (!ref || typeof ref.name !== 'string' || !Number.isSafeInteger(ref.bytes) ||
        ref.bytes <= 0 || Object.keys(ref).length !== 2 ||
        !extensions.some(ext => ref.name === number + '-' + v.id + '.' + ext)) bad();
  }
  check(v.movie, movieExtensions);
  if (v.kind === live) check(v.still, stillExtensions);
  else if (v.still !== null) bad();
  if (v.movie.bytes + (v.still?.bytes ?? 0) > limits.bytes) bad();
  return v;
}

export function createMomentStore(storage, { Directory, File, Paths }, now = Date.now) {
  const folder = new Directory(Paths.document, 'meow-moments');
  const file = ref => new File(folder, ref.name);
  const parts = record => [record?.movie, record?.still].filter(Boolean);
  let lastId = 0;
  let tail = Promise.resolve();

  // The previous app could store an independent movie here. Leave that
  // index and file untouched, even when the same card gains a Live Photo.
  async function read(number) {
    const key = momentKey(number);
    const original = parseMoment(number, await storage.getItem(key));
    if (original?.kind !== 'video') return { key, record: original };
    const alternate = '@meow-pass/live-back-v1/' + number;
    const record = parseMoment(number, await storage.getItem(alternate));
    if (record && record.kind !== live) bad();
    return { key: alternate, record, reserved: original.id };
  }
  function serial(task) {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  }
  function cleanup(files) {
    let complete = true;
    for (const item of files) {
      try { if (item.exists) item.delete(); } catch { complete = false; }
    }
    return complete;
  }

  function load(number) {
    return serial(async () => {
      const { record } = await read(number);
      if (!record) return null;
      const matches = ref => {
        const resource = file(ref);
        return resource.exists && resource.size === ref.bytes;
      };
      const stillUri = matches(record.still) ? file(record.still).uri : null;
      const movieUri = matches(record.movie) ? file(record.movie).uri : null;
      return { ...record, stillUri, movieUri, available: !!stillUri && !!movieUri };
    });
  }

  // The expected revision is captured before opening the system picker.
  // A stale dialog must not replace a newer attachment.
  function commit(number, expectedId, selection) {
    return serial(async () => {
      const { key, record: previous, reserved } = await read(number);
      if ((previous?.id ?? null) !== expectedId) {
        throw new MomentError('这张卡的现场已变化，请重新打开再试。');
      }
      const oldFiles = parts(previous).map(file);
      if (selection === null) {
        if (!previous) return { cleaned: true };
        await storage.removeItem(key);
        return { cleaned: cleanup(oldFiles) };
      }
      if (selection?.kind !== live || !selection.still) bad();
      const { kind, duration, movie, still } = selection;
      const id = Math.max(now(), lastId + 1, (previous?.id ?? 0) + 1, (reserved ?? 0) + 1);
      lastId = id;
      const copies = [];
      function plan(asset, extensions) {
        const { uri, ext } = pickedFile(asset, extensions);
        const from = new File(uri);
        if (!from.exists || !from.size) bad('系统临时文件已失效，请取消预览后重新选择实况原片。');
        const ref = { name: number + '-' + id + '.' + ext, bytes: from.size };
        const to = file(ref);
        if (to.exists || to.uri === from.uri) bad();
        copies.push({ from, to, ref });
        return ref;
      }
      const record = {
        version: 1, number, id, kind, duration,
        movie: plan(movie, movieExtensions), still: plan(still, stillExtensions),
      };
      if (copies.reduce((n, p) => n + p.ref.bytes, 0) > limits.bytes) {
        throw new MomentError('实况照片超过 100 MB，请重新选择。');
      }
      const raw = JSON.stringify(record);
      parseMoment(number, raw);
      folder.create({ intermediates: true, idempotent: true });
      const staged = [];
      try {
        for (const { from, to, ref } of copies) {
          if (to.exists) bad();
          staged.push(to);
          await from.copy(to);
          if (!to.exists || to.size !== ref.bytes) bad();
        }
        await storage.setItem(key, raw);
      } catch (error) {
        if (!cleanup(staged)) throw new MomentError('保存失败，可能有临时副本未清理。原记录已保留。');
        throw error;
      }
      return { cleaned: cleanup(oldFiles) };
    });
  }

  return { load, commit };
}

// Never mount a player on the hidden face, while flipping, or during review.
export function inlinePair(record, { settled, reduced, pending, active }) {
  if (!settled || reduced || pending || !active || !record?.available || record.kind !== live) return null;
  return JSON.stringify([record.still.name, record.movie.name]);
}
