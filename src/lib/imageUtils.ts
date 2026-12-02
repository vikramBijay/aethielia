const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.82;
const MAX_BASE64_BYTES = 450_000;

export interface PreparedImage {
  dataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
}

/**
 * Resizes and compresses a user-selected or pasted screenshot in the browser
 * so Vision API calls stay fast and well within free-tier payload/token limits.
 */
export async function prepareScreenshotFile(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Only image files (PNG, JPG, WebP) are supported.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode the selected image."));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context is unavailable in this browser.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = JPEG_QUALITY;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > MAX_BASE64_BYTES && quality > 0.45) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }

    if (dataUrl.length > MAX_BASE64_BYTES) {
      throw new Error("Screenshot is too large even after compression. Please crop it.");
    }

    return {
      dataUrl,
      width,
      height,
      sizeKb: Math.round((dataUrl.length * 0.75) / 1024),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
