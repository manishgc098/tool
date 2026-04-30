import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export async function pdfFileToImages(file: File, scale = 2): Promise<string[]> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  const urls: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    // pdfjs-dist v5 requires `canvas` as the primary parameter;
    // `canvasContext` is deprecated/backwards-compat.
    await page.render({ canvas, viewport }).promise;
    urls.push(canvas.toDataURL('image/jpeg', 0.92));
    page.cleanup();
  }

  pdf.destroy();
  return urls;
}
