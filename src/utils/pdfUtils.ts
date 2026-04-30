import { jsPDF } from 'jspdf';

export async function exportToPDF(images: string[], _title: string): Promise<Blob> {
  const pdf = new jsPDF({ unit: 'px', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < images.length; i++) {
    if (i > 0) pdf.addPage();
    const img = await loadImage(images[i]);
    const aspect = img.naturalWidth / img.naturalHeight;
    let w = pageWidth;
    let h = pageWidth / aspect;
    if (h > pageHeight) {
      h = pageHeight;
      w = h * aspect;
    }
    const x = (pageWidth - w) / 2;
    const y = (pageHeight - h) / 2;
    pdf.addImage(img.src, 'JPEG', x, y, w, h);
  }
  return pdf.output('blob');
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
