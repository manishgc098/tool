# Avenue Scanner

A web-based document scanning and conversion tool built with React + Vite + TypeScript + Tailwind CSS.

## Features

- Document scanning with auto edge detection (OpenCV.js)
- Image filters: Magic Color, Grayscale, Lighten, B&W, Invert
- PDF Tools: Merge, Split, Delete pages, Sort, Rotate, PDF to JPG
- Format Conversion: PDF to Word, Word to PDF, PDF to Excel, Excel to PDF, PDF to PPT, PPT to PDF
- OCR text extraction
- Dark/Light theme support

## Running Locally

### Frontend only (without conversion features)

```bash
npm install
npm run dev
```

### Full stack (with conversion features)

Terminal 1 - Backend:
```bash
cd backend
npm install
npm start
```

Terminal 2 - Frontend:
```bash
npm install
npm run dev
```

The frontend will be at `http://localhost:5173` and the backend API at `http://localhost:3001`.

## Building for Production

```bash
npm run build
```

## Tech Stack

- React 19 + TypeScript
- Vite 8
- Tailwind CSS 4
- Zustand (state management)
- pdf-lib (PDF manipulation)
- OpenCV.js (edge detection)
- Tesseract.js (OCR)

## Backend API

The backend provides conversion endpoints:

- `POST /api/convert/pdf-to-word` - Convert PDF to DOCX
- `POST /api/convert/word-to-pdf` - Convert DOCX to PDF
- `POST /api/convert/pdf-to-excel` - Convert PDF to XLSX
- `POST /api/convert/excel-to-pdf` - Convert XLSX to PDF
- `POST /api/convert/pdf-to-ppt` - Convert PDF to PPTX
- `POST /api/convert/ppt-to-pdf` - Convert PPTX to PDF

All endpoints accept `multipart/form-data` with a `file` field.
