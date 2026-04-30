const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

async function convertFile(file: File, endpoint: string, outputName: string): Promise<void> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/api/convert/${endpoint}`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Conversion failed');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outputName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function convertImage(file: File, endpoint: string, outputExt: string): Promise<void> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/api/convert/${endpoint}`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Conversion failed');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name.replace(/\.[^.]+$/, outputExt);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function smartTranslation(file: File): Promise<void> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_URL}/api/convert/smart-translation`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Translation failed');
  }

  const result = await response.json();

  // Open translation result in new window/tab
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Smart Translation</title>
        <style>
          body { font-family: Arial, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; }
          h2 { color: #3b4db8; }
          .section { margin: 20px 0; padding: 20px; background: #f5f5f5; border-radius: 8px; }
          .label { font-weight: bold; color: #666; margin-bottom: 10px; }
          pre { white-space: pre-wrap; word-wrap: break-word; }
        </style>
      </head>
      <body>
        <h2>Smart Translation Results</h2>
        <div class="section">
          <div class="label">Original Text:</div>
          <pre>${result.originalText || 'No text detected'}</pre>
        </div>
        <div class="section">
          <div class="label">Translated Text:</div>
          <pre>${result.translatedText || 'Translation not available'}</pre>
        </div>
      </body>
      </html>
    `);
  }
}

export const conversionApi = {
  pdfToWord: (file: File) => convertFile(file, 'pdf-to-word', file.name.replace('.pdf', '.docx')),
  wordToPdf: (file: File) => convertFile(file, 'word-to-pdf', file.name.replace(/\.docx?$/, '.pdf')),
  pdfToExcel: (file: File) => convertFile(file, 'pdf-to-excel', file.name.replace('.pdf', '.xlsx')),
  excelToPdf: (file: File) => convertFile(file, 'excel-to-pdf', file.name.replace(/\.xlsx?$/, '.pdf')),
  pdfToPpt: (file: File) => convertFile(file, 'pdf-to-ppt', file.name.replace('.pdf', '.pptx')),
  pptToPdf: (file: File) => convertFile(file, 'ppt-to-pdf', file.name.replace(/\.pptx?$/, '.pdf')),
  imageToWord: (file: File) => convertImage(file, 'image-to-word', '.docx'),
  imageToExcel: (file: File) => convertImage(file, 'image-to-excel', '.xlsx'),
  smartTranslation: (file: File) => smartTranslation(file),
};
