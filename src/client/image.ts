const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** Decodes an image file and runs fn on it; the file's object URL lives until fn returns. */
async function withImage<T>(file: File, fn: (img: HTMLImageElement) => T): Promise<T> {
  if (!file.type.startsWith("image/")) throw new Error("শুধু ছবি ফাইল দিন");
  if (file.size > MAX_FILE_BYTES) throw new Error("ছবিটি অনেক বড় (১৫ MB এর কম দিন)");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("ছবিটি পড়া যায়নি — JPG বা PNG ছবি দিন"));
      el.src = url;
    });
    return fn(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function render(img: HTMLImageElement, maxSize: number, quality: number, keepPng = false): string {
  const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("ছবি প্রসেস করা যায়নি");
  if (!keepPng) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return keepPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", quality);
}

/** Reads an image file and returns a compressed JPEG/PNG data URL that fits in maxSize x maxSize. */
export async function compressImage(file: File, maxSize = 320, quality = 0.82, keepPng = false): Promise<string> {
  return withImage(file, (img) => render(img, maxSize, quality, keepPng));
}

/** A JPEG data URL no longer than maxChars: lowers the quality first, then the size. */
function renderWithin(img: HTMLImageElement, maxSize: number, maxChars: number): string {
  let size = maxSize;
  for (let round = 0; round < 6; round++) {
    for (const quality of [0.82, 0.72, 0.62]) {
      const out = render(img, size, quality);
      if (out.length <= maxChars) return out;
    }
    size = Math.round(size * 0.8);
  }
  throw new Error("ছবিটি ছোট করা যায়নি — অন্য ছবি দিন");
}

/** A picture for the website: a large version (up to 1280px) and a small one for lists. */
export async function preparePhoto(file: File, limits: { maxChars: number; thumbChars: number }): Promise<{ data: string; thumb: string }> {
  return withImage(file, (img) => ({ data: renderWithin(img, 1280, limits.maxChars), thumb: renderWithin(img, 480, limits.thumbChars) }));
}
