import { COMPRESS_JPEG_QUALITY, COMPRESS_LONG_SIDE_PX, UPLOAD_MAX_BYTES, type UploadMimeType } from "@kya/shared";

export interface PreparedFile {
  blob: Blob;
  mimeType: UploadMimeType;
  fileName: string;
}

export type PrepareError = "badType" | "tooLarge" | "heicFailed";

const IMAGE_LIKE = /^image\/(jpeg|png|heic|heif|webp)$/i;

function isHeic(file: File): boolean {
  return /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

/** Compress images to JPEG (long side 1600 px, quality 0.8; re-encoding drops EXIF). PDFs pass through. */
export async function prepareFile(file: File): Promise<PreparedFile | PrepareError> {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    if (file.size > UPLOAD_MAX_BYTES) return "tooLarge";
    return { blob: file, mimeType: "application/pdf", fileName: file.name };
  }
  if (!IMAGE_LIKE.test(file.type) && !isHeic(file)) return "badType";
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return isHeic(file) ? "heicFailed" : "badType";
  }
  const scale = Math.min(1, COMPRESS_LONG_SIDE_PX / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "badType";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", COMPRESS_JPEG_QUALITY));
  if (!blob) return "badType";
  if (blob.size > UPLOAD_MAX_BYTES) return "tooLarge";
  const base = file.name.replace(/\.[^.]+$/, "") || "photo";
  return { blob, mimeType: "image/jpeg", fileName: `${base}.jpg` };
}

export async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** PUT with progress (fetch has no upload progress). Resolves true on 2xx. */
export function putWithProgress(url: string, blob: Blob, headers: Record<string, string>, onProgress: (pct: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.ontimeout = () => resolve(false);
    xhr.timeout = 5 * 60 * 1000;
    xhr.send(blob);
  });
}

export interface Capture {
  lat: number;
  lng: number;
  accuracyM: number;
  capturedAt: string;
}

export function getLocation(): Promise<Capture | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: Math.round(pos.coords.accuracy),
          capturedAt: new Date(pos.timestamp || Date.now()).toISOString(),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}
