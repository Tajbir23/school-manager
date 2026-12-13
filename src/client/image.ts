/** Reads an image file and returns a compressed JPEG/PNG data URL that fits in maxSize x maxSize. */
export async function compressImage(file: File, maxSize = 320, quality = 0.82, keepPng = false): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("শুধু ছবি ফাইল দিন");
  if (file.size > 15 * 1024 * 1024) throw new Error("ছবিটি অনেক বড় (১৫ MB এর কম দিন)");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("ছবিটি পড়া যায়নি"));
      el.src = url;
    });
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
    ctx.drawImage(img, 0, 0, w, h);
    return keepPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
