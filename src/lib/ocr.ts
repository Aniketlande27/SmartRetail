// Free, in-browser OCR (Tesseract). Languages: English, Hindi, Marathi. The first run downloads the language data (a few MB).
// The photo stays on the device.
export async function ocrImage(file: File, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng+hin+mar", 1, { logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") onProgress?.(m.progress); } });
  try { const { data } = await worker.recognize(file); return data.text; } finally { await worker.terminate(); }
}
