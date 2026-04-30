const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { PDFDocument } = require('pdf-lib');
const docx = require('docx');
const xlsx = require('xlsx');
const PptxGenJS = require('pptxgenjs');
const { PDFParse } = require('pdf-parse');
const tesseract = require('tesseract.js');
const mammoth = require('mammoth');

const app = express();
const upload = multer({ dest: 'uploads/' });

app.use(cors());
app.use(express.json());

// Ensure uploads directory exists
if (!fs.existsSync('uploads')) {
  fs.mkdirSync('uploads');
}

// PDF to Word - Extract text and create DOCX
app.post('/api/convert/pdf-to-word', upload.single('file'), async (req, res) => {
  try {
    const pdfBuffer = fs.readFileSync(req.file.path);
    const parser = new PDFParse({ data: pdfBuffer });
    const textResult = await parser.getText();

    // Create Word document
    const doc = new docx.Document({
      sections: [{
        properties: {},
        children: [
          new docx.Paragraph({
            children: [new docx.TextRun(textResult.text)],
          }),
        ],
      }],
    });

    const buffer = await docx.Packer.toBuffer(doc);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace('.pdf', '')}.docx"`);
    res.send(buffer);

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('PDF to Word error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// Word to PDF - Read DOCX and create PDF (text only)
app.post('/api/convert/word-to-pdf', upload.single('file'), async (req, res) => {
  try {
    // Extract text from Word document using mammoth
    const result = await mammoth.extractRawText({ path: req.file.path });
    const text = result.value;

    // Create PDF
    const pdfDoc = await PDFDocument.create();

    // Split text into pages (roughly 3000 chars per page)
    const chunks = text.match(/[\s\S]{1,3000}/g) || [text];

    for (const chunk of chunks) {
      const page = pdfDoc.addPage();
      const { width, height } = page.getSize();

      // Split chunk into lines that fit page width
      const lines = [];
      const words = chunk.split(' ');
      let currentLine = '';

      for (const word of words) {
        if (currentLine.length + word.length + 1 < 90) {
          currentLine += (currentLine ? ' ' : '') + word;
        } else {
          lines.push(currentLine);
          currentLine = word;
        }
      }
      if (currentLine) lines.push(currentLine);

      // Draw lines
      let y = height - 50;
      for (const line of lines.slice(0, 50)) { // max 50 lines per page
        if (y < 50) break;
        page.drawText(line, { x: 50, y, size: 12, maxWidth: width - 100 });
        y -= 15;
      }
    }

    const pdfBytes = await pdfDoc.save();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace('.docx', '').replace('.doc', '')}.pdf"`);
    res.send(Buffer.from(pdfBytes));

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('Word to PDF error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// PDF to Excel - Extract text as CSV-like format
app.post('/api/convert/pdf-to-excel', upload.single('file'), async (req, res) => {
  try {
    const pdfBuffer = fs.readFileSync(req.file.path);
    const parser = new PDFParse({ data: pdfBuffer });
    const textResult = await parser.getText();

    // Create simple Excel with extracted text
    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.aoa_to_sheet([['Extracted Text'], [textResult.text]]);
    xlsx.utils.book_append_sheet(wb, ws, 'Sheet1');

    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace('.pdf', '')}.xlsx"`);
    res.send(buffer);

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('PDF to Excel error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// Excel to PDF - Convert sheets to PDF
app.post('/api/convert/excel-to-pdf', upload.single('file'), async (req, res) => {
  try {
    const workbook = xlsx.readFile(req.file.path);

    // Create PDF
    const pdfDoc = await PDFDocument.create();
    let currentPage = pdfDoc.addPage();
    let { width, height } = currentPage.getSize();
    let y = height - 50;

    // Convert each sheet
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const jsonData = xlsx.utils.sheet_to_json(sheet, { header: 1 });

      // Draw sheet name
      if (y < 100) {
        currentPage = pdfDoc.addPage();
        y = height - 50;
      }
      currentPage.drawText(`Sheet: ${sheetName}`, { x: 50, y, size: 14, color: { r: 0, g: 0, b: 1 } });
      y -= 30;

      // Draw rows
      for (const row of jsonData.slice(0, 50)) { // Limit rows
        if (y < 50) {
          currentPage = pdfDoc.addPage();
          y = height - 50;
        }
        const rowText = row.join(' | ').substring(0, 100);
        currentPage.drawText(rowText, { x: 50, y, size: 10 });
        y -= 15;
      }
      y -= 20;
    }

    const pdfBytes = await pdfDoc.save();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace('.xlsx', '').replace('.xls', '')}.pdf"`);
    res.send(Buffer.from(pdfBytes));

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('Excel to PDF error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// PDF to PPT - Create presentation from PDF text
app.post('/api/convert/pdf-to-ppt', upload.single('file'), async (req, res) => {
  try {
    const pdfBuffer = fs.readFileSync(req.file.path);
    const parser = new PDFParse({ data: pdfBuffer });
    const textResult = await parser.getText();

    // Create PowerPoint
    const pres = new PptxGenJS();
    pres.layout = 'LAYOUT_16x9';

    // Split text into chunks for slides
    const chunks = textResult.text.match(/[\s\S]{1,500}/g) || [textResult.text];

    for (const chunk of chunks.slice(0, 10)) { // Limit to 10 slides
      const slide = pres.addSlide();
      slide.addText(chunk, { x: 0.5, y: 0.5, w: 9, h: 5, fontSize: 18 });
    }

    const buffer = await pres.write({ outputType: 'nodebuffer' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace('.pdf', '')}.pptx"`);
    res.send(buffer);

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('PDF to PPT error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// PPT to PDF - Extract text from PPTX slides
app.post('/api/convert/ppt-to-pdf', upload.single('file'), async (req, res) => {
  try {
    // Read PPTX as ZIP and extract slide XML
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(req.file.path);
    const entries = zip.getEntries();

    // Find slide files
    const slideFiles = entries
      .filter(entry => entry.entryName.match(/ppt\/slides\/slide\d+\.xml$/))
      .sort((a, b) => {
        const numA = parseInt(a.entryName.match(/slide(\d+)/)[1]);
        const numB = parseInt(b.entryName.match(/slide(\d+)/)[1]);
        return numA - numB;
      });

    // Create PDF
    const pdfDoc = await PDFDocument.create();

    // Process each slide (limit to 20)
    for (let i = 0; i < Math.min(slideFiles.length, 20); i++) {
      const slideXml = slideFiles[i].getData().toString('utf8');

      // Extract text from XML (remove tags)
      const textContent = slideXml
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const page = pdfDoc.addPage();
      const { width, height } = page.getSize();

      // Draw slide number
      page.drawText(`Slide ${i + 1}`, { x: 50, y: height - 50, size: 14, color: { r: 0, g: 0, b: 1 } });

      // Draw text content
      let y = height - 80;
      const words = textContent.split(/\s+/);
      const lines = [];
      let currentLine = '';

      for (const word of words) {
        if (currentLine.length + word.length + 1 < 100) {
          currentLine += (currentLine ? ' ' : '') + word;
        } else {
          lines.push(currentLine);
          currentLine = word;
        }
      }
      if (currentLine) lines.push(currentLine);

      for (const line of lines.slice(0, 45)) {
        if (y < 50) break;
        page.drawText(line, { x: 50, y, size: 10, maxWidth: width - 100 });
        y -= 14;
      }
    }

    const pdfBytes = await pdfDoc.save();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace(/\.pptx?$/, '')}.pdf"`);
    res.send(Buffer.from(pdfBytes));

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('PPT to PDF error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// Image to Word - OCR and create DOCX
app.post('/api/convert/image-to-word', upload.single('file'), async (req, res) => {
  try {
    // Perform OCR on the image
    const result = await tesseract.recognize(req.file.path, 'eng');
    const extractedText = result.data.text;

    // Create Word document with extracted text
    const paragraphs = extractedText.split('\n').filter(line => line.trim()).map(line =>
      new docx.Paragraph({
        children: [new docx.TextRun(line)],
      })
    );

    // Add empty paragraph if no text found
    if (paragraphs.length === 0) {
      paragraphs.push(new docx.Paragraph({
        children: [new docx.TextRun('No text detected in image.')],
      }));
    }

    const doc = new docx.Document({
      sections: [{
        properties: {},
        children: paragraphs,
      }],
    });

    const buffer = await docx.Packer.toBuffer(doc);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace(/\.[^.]+$/, '')}.docx"`);
    res.send(buffer);

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('Image to Word error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// Image to Excel - OCR with table detection
app.post('/api/convert/image-to-excel', upload.single('file'), async (req, res) => {
  try {
    // Perform OCR on the image
    const result = await tesseract.recognize(req.file.path, 'eng');
    const extractedText = result.data.text;

    // Parse text into table structure (tab or comma separated, or multi-line)
    const lines = extractedText.split('\n').filter(line => line.trim());
    const rows = lines.map(line => {
      // Try to split by tabs or multiple spaces
      const cells = line.split(/\t+|\s{2,}/).map(cell => cell.trim()).filter(cell => cell);
      return cells.length > 0 ? cells : [line.trim()];
    });

    // Create Excel workbook
    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.aoa_to_sheet(rows.length > 0 ? rows : [['No text detected in image.']]);
    xlsx.utils.book_append_sheet(wb, ws, 'Extracted Data');

    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${req.file.originalname.replace(/\.[^.]+$/, '')}.xlsx"`);
    res.send(buffer);

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('Image to Excel error:', error);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

// Smart Translation - OCR and translate
app.post('/api/convert/smart-translation', upload.single('file'), async (req, res) => {
  try {
    // Detect language and perform OCR
    const result = await tesseract.recognize(req.file.path, 'eng+spa+fra+deu+ita+por+rus+chi_sim+chi_tra+jpn+kor+ara+hin+tha+vie');
    const extractedText = result.data.text;
    const detectedLang = result.data.detected_lang || 'unknown';

    // Simple mock translation (reverse text as placeholder)
    // In production, integrate with Google Translate, DeepL, or similar API
    const mockTranslate = (text) => {
      // This is a placeholder - replace with actual translation API
      return `[Translated to English]\n\n${text}`;
    };

    const translatedText = mockTranslate(extractedText);

    res.json({
      originalText: extractedText || 'No text detected in image.',
      translatedText: extractedText ? translatedText : 'No text available to translate.',
      detectedLanguage: detectedLang,
      targetLanguage: 'en',
    });

    fs.unlinkSync(req.file.path);
  } catch (error) {
    console.error('Smart Translation error:', error);
    res.status(500).json({ error: 'Translation failed' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Conversion API server running on port ${PORT}`);
});
