import { isLocal } from './wallet.js';
import { validCrop } from './framing.js';
import { pngBounds } from './pngBounds.js';

export class PhotoError extends Error {}

export function supportsCutout(nativeModule) {
  try {
    return typeof nativeModule?.extract === 'function' && nativeModule.isAvailable?.() === true;
  } catch {
    return false;
  }
}

// Only inspect PNG metadata here. A channel alone doesn't prove the background
// is clear, so the editor also requires a visual check against the colored card.
export async function supportsTransparency(file, readOnly) {
  const handle = file.open(readOnly);
  try {
    const header = await handle.readBytes(33);
    const signature = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82];
    if (header.length !== 33 || signature.some((v, i) => header[i] !== v)) return false;
    if (header[25] === 4 || header[25] === 6) return true;
    // Indexed, grayscale and RGB PNGs can declare transparency with tRNS before IDAT.
    for (let i = 0; i < 128; i++) {
      const chunk = await handle.readBytes(8);
      if (chunk.length !== 8) break;
      const size = new DataView(chunk.buffer, chunk.byteOffset, 4).getUint32(0);
      const type = String.fromCharCode(...chunk.subarray(4));
      if (type === 'IDAT' || type === 'IEND' || size > 32 * 1024 * 1024) break;
      if (type === 'tRNS') {
        if (size === 0 || size > 256) return false;
        const values = await handle.readBytes(size);
        return values.length === size && (header[25] !== 3 || values.some((a) => a < 255));
      }
      handle.offset += size + 4;
    }
    return false;
  } finally {
    handle.close();
  }
}

export function createPhotos(picker, { File, FileMode, Paths }, nativeModule) {
  const automatic = supportsCutout(nativeModule);
  const options = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
    preferredAssetRepresentationMode: picker.UIImagePickerPreferredAssetRepresentationMode.Current,
  };

  async function pick(source, onProcessing) {
    const useVision = source === 'camera' || source === 'photo';
    if (useVision && !automatic) {
      throw new PhotoError('当前版本不支持自动抠图，请导入已抠好的透明 PNG。');
    }
    let uri;
    if (source === 'file') {
      const chosen = await File.pickFileAsync({ mimeTypes: ['image/png'] });
      if (chosen.canceled) return null;
      uri = chosen.result?.uri;
    } else {
      if (source === 'camera') {
        const permission = await picker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          throw new PhotoError(permission.canAskAgain
            ? '拍照需要相机权限，也可以从相册选取猫咪照片。'
            : '相机权限已关闭。可改用相册，或在 iPhone 设置中允许相机访问。');
        }
      }
      // The system photo picker grants access to the chosen item only.
      const result = source === 'camera'
        ? await picker.launchCameraAsync(options)
        : await picker.launchImageLibraryAsync(options);
      if (result.canceled) return null;
      uri = result.assets?.[0]?.uri;
    }
    if (!isLocal(uri)) throw new PhotoError('无法读取这张图片，请选择本机上的图片。');

    if (!useVision) {
      const file = new File(uri);
      if (!await supportsTransparency(file, FileMode.ReadOnly)) {
        throw new PhotoError('请选择已去掉背景的透明 PNG。普通照片和白底图片不能直接制票。');
      }
      onProcessing?.('正在整理透明留白…');
      const selection = { uris: [uri], generated: false };
      try {
        const crop = typeof nativeModule?.pngBounds === 'function'
          ? await nativeModule.pngBounds(uri)
          : await pngBounds(file);
        if (validCrop(crop) && (crop[4] < crop[0] || crop[5] < crop[1])) {
          selection.crop = crop;
        }
      } catch {
        // Framing is optional. The original file still goes to the visual review.
      }
      return selection;
    }

    onProcessing?.('正在本机分离主体…');
    let uris;
    try {
      uris = await nativeModule.extract(uri);
    } catch {
      throw new PhotoError('本机抠图失败。请换一张主体清晰、背景简单的照片，或直接导入透明 PNG。');
    }
    if (!Array.isArray(uris) || !uris.length ||
        !uris.every((result) => isLocal(result) && result !== uri && result.endsWith('.png'))) {
      throw new PhotoError('没有分离出主体，请换一张猫咪轮廓更清晰的照片。');
    }
    return { uris, generated: true };
  }

  // Only our native module's own temporary files may be removed.
  function release(selection) {
    if (!selection?.generated) return;
    for (const uri of selection.uris) {
      if (!uri.startsWith(Paths.cache.uri) || !/\/meow-[a-f0-9-]+\.png$/i.test(uri)) continue;
      try {
        const image = new File(uri);
        if (image.exists) image.delete();
      } catch {
        // iOS can reclaim cache files independently.
      }
    }
  }

  return { automatic, pick, release };
}
