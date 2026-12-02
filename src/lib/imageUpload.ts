const MAX_IMAGE_DIMENSION = 1100;
const JPEG_QUALITY = 0.76;
const TARGET_MAX_DATA_URL_CHARS = 580_000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a valid image.'));
    img.src = src;
  });
}

function encodeCanvasJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number,
): string | null {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (!width || !height) return null;

  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Resizes and compresses a browser image File to a compact JPEG data URL
 * so mobile camera photos sync reliably across all devices via Firestore.
 */
export async function preparePhotoDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not a supported image file (JPG, PNG, or WebP).`);
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  try {
    const img = await loadImage(rawDataUrl);
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (!width || !height) {
      return rawDataUrl;
    }

    // If image is already compact, valid format, and safely below target size, keep as-is
    if (
      Math.max(width, height) <= MAX_IMAGE_DIMENSION &&
      rawDataUrl.length <= 320_000 &&
      /^data:image\/(jpeg|png|webp);base64,/.test(rawDataUrl)
    ) {
      return rawDataUrl;
    }

    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: MAX_IMAGE_DIMENSION, quality: JPEG_QUALITY },
      { maxDim: 960, quality: 0.68 },
      { maxDim: 800, quality: 0.58 },
      { maxDim: 640, quality: 0.5 },
    ];

    let best = rawDataUrl;
    for (const attempt of attempts) {
      const candidate = encodeCanvasJpeg(img, attempt.maxDim, attempt.quality);
      if (candidate) {
        best = candidate;
        if (candidate.length <= TARGET_MAX_DATA_URL_CHARS) {
          return candidate;
        }
      }
    }

    return best;
  } catch {
    return rawDataUrl;
  }
}
