import { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PDFDocument, degrees } from 'pdf-lib';
import { pdfFileToImages } from '@/utils/pdfToImages';
import {
  Merge,
  Split,
  Trash2,
  ArrowUpDown,
  RotateCcw,
  Image,
  Upload,
  Loader2,
} from 'lucide-react';

type Tool = 'merge' | 'split' | 'delete' | 'sort' | 'rotate' | 'pdf-to-jpg';

interface ToolDef {
  value: Tool;
  label: string;
  icon: React.ReactNode;
}

const tools: ToolDef[] = [
  { value: 'merge', label: 'Merge PDF', icon: <Merge className="w-4 h-4" /> },
  { value: 'split', label: 'Split PDF', icon: <Split className="w-4 h-4" /> },
  { value: 'delete', label: 'Delete Pages', icon: <Trash2 className="w-4 h-4" /> },
  { value: 'sort', label: 'Sort Pages', icon: <ArrowUpDown className="w-4 h-4" /> },
  { value: 'rotate', label: 'Rotate PDF', icon: <RotateCcw className="w-4 h-4" /> },
  { value: 'pdf-to-jpg', label: 'PDF to JPG', icon: <Image className="w-4 h-4" /> },
];

export default function PdfTools() {
  const [searchParams, setSearchParams] = useSearchParams();
  const active = (searchParams.get('tool') as Tool) || 'merge';
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [processing, setProcessing] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const uploaded = Array.from(e.target.files || []);
      const items: { file: File; url: string }[] = [];
      for (const file of uploaded) {
        items.push({ file, url: URL.createObjectURL(file) });
      }
      setFiles(items);
      setError(null);
      // Generate previews
      if (items[0]) {
        try {
          const imgs = await pdfFileToImages(items[0].file, 1);
          setPreviewUrls(imgs);
        } catch (e) {
          console.error('PDF preview failed:', e);
          setError('Failed to read PDF. The file may be corrupted or password-protected.');
        }
      }
    },
    []
  );

  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runMerge = async () => {
    if (files.length < 2) return alert('Select 2+ PDF files');
    setProcessing(true);
    setError(null);
    try {
    const merged = await PDFDocument.create();
    for (const { file } of files) {
      const buf = await file.arrayBuffer();
      const pdf = await PDFDocument.load(buf);
      const pages = await merged.copyPages(pdf, pdf.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
    }
    const bytes = await merged.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), 'merged.pdf');
    } catch (e) {
      console.error('Merge failed:', e);
      setError('Failed to merge PDFs. Please check that all files are valid.');
    }
    setProcessing(false);
  };

  const runSplit = async () => {
    if (!files[0]) return alert('Select a PDF');
    setProcessing(true);
    setError(null);
    try {
    const buf = await files[0].file.arrayBuffer();
    const pdf = await PDFDocument.load(buf);
    const count = pdf.getPageCount();
    for (let i = 0; i < count; i++) {
      const out = await PDFDocument.create();
      const [page] = await out.copyPages(pdf, [i]);
      out.addPage(page);
      const bytes = await out.save();
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), `page-${i + 1}.pdf`);
    }
    } catch (e) {
      console.error('Split failed:', e);
      setError('Failed to split PDF. The file may be corrupted.');
    }
    setProcessing(false);
  };

  const runDelete = async (pageNumbers: number[]) => {
    if (!files[0]) return alert('Select a PDF');
    setProcessing(true);
    setError(null);
    try {
    const buf = await files[0].file.arrayBuffer();
    const pdf = await PDFDocument.load(buf);
    const keep = pdf.getPageIndices().filter((i) => !pageNumbers.includes(i));
    const out = await PDFDocument.create();
    const pages = await out.copyPages(pdf, keep);
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), 'deleted.pdf');
    } catch (e) {
      console.error('Delete failed:', e);
      setError('Failed to process PDF. Please try again.');
    }
    setProcessing(false);
  };

  const runRotate = async (deg: number) => {
    if (!files[0]) return alert('Select a PDF');
    setProcessing(true);
    setError(null);
    try {
    const buf = await files[0].file.arrayBuffer();
    const pdf = await PDFDocument.load(buf);
    pdf.getPages().forEach((p) => p.setRotation(degrees((p.getRotation().angle + deg) % 360)));
    const bytes = await pdf.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), 'rotated.pdf');
    } catch (e) {
      console.error('Rotate failed:', e);
      setError('Failed to rotate PDF. The file may be corrupted.');
    }
    setProcessing(false);
  };

  const runPdfToJpg = async () => {
    if (!files[0]) return alert('Select a PDF');
    setProcessing(true);
    setError(null);
    try {
    const images = await pdfFileToImages(files[0].file, 2);
    images.forEach((url, idx) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = `page-${idx + 1}.jpg`;
      a.click();
    });
    } catch (e) {
      console.error('PDF to JPG failed:', e);
      setError('Failed to convert PDF. The file may be corrupted or password-protected.');
    }
    setProcessing(false);
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      <aside className="w-64 bg-white border-r border-gray-200 p-4">
        <h2 className="text-sm font-semibold text-gray-900 mb-3">PDF Tools</h2>
        <div className="space-y-1">
          {tools.map((t) => (
            <button
              key={t.value}
              onClick={() => setSearchParams({ tool: t.value })}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${
                active === t.value ? 'bg-blue-50 text-blue-600 font-medium' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </aside>

      <main className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-2xl mx-auto">
          <div className="mb-6">
            <label className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed border-gray-300 rounded-2xl bg-white cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition">
              <input type="file" accept="application/pdf" multiple={active === 'merge'} className="hidden" onChange={handleUpload} />
              <Upload className="w-8 h-8 text-blue-600 mb-2" />
              <p className="text-gray-600 font-medium">Click to upload PDF{active === 'merge' ? 's' : ''}</p>
              {files.length > 0 && (
                <p className="text-sm text-gray-500 mt-1">{files.map((f) => f.file.name).join(', ')}</p>
              )}
            </label>
          </div>

          {active === 'merge' && (
            <MergePanel processing={processing} onRun={runMerge} count={files.length} />
          )}
          {active === 'split' && (
            <SplitPanel processing={processing} onRun={runSplit} count={previewUrls.length} />
          )}
          {active === 'delete' && (
            <DeletePanel processing={processing} onRun={runDelete} previews={previewUrls} />
          )}
          {active === 'sort' && (
            <SortPanel processing={processing} onRun={runDelete} previews={previewUrls} />
          )}
          {active === 'rotate' && (
            <RotatePanel processing={processing} onRun={runRotate} />
          )}
          {active === 'pdf-to-jpg' && (
            <PdfToJpgPanel processing={processing} onRun={runPdfToJpg} count={previewUrls.length} />
          )}
        </div>
      </main>
    </div>
  );
}

function MergePanel({ processing, onRun, count }: { processing: boolean; onRun: () => void; count: number }) {
  return (
    <>
      <p className="text-gray-600 mb-4">Combine multiple PDFs into one document.</p>
      <button
        onClick={onRun}
        disabled={processing || count < 2}
        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-medium rounded-lg transition flex items-center justify-center gap-2"
      >
        {processing && <Loader2 className="w-4 h-4 animate-spin" />}
        Merge PDFs
      </button>
    </>
  );
}

function SplitPanel({ processing, onRun, count }: { processing: boolean; onRun: () => void; count: number }) {
  return (
    <>
      <p className="text-gray-600 mb-4">Split each page into a separate PDF file.</p>
      <button
        onClick={onRun}
        disabled={processing || count === 0}
        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-medium rounded-lg transition flex items-center justify-center gap-2"
      >
        {processing && <Loader2 className="w-4 h-4 animate-spin" />}
        Split into {count} page{count > 1 ? 's' : ''}
      </button>
    </>
  );
}

function DeletePanel({ processing, onRun, previews }: { processing: boolean; onRun: (pages: number[]) => void; previews: string[] }) {
  const [selected, setSelected] = useState<number[]>([]);

  const toggle = (idx: number) => {
    setSelected((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };

  return (
    <>
      <p className="text-gray-600 mb-4">Select pages to delete. Unselected pages will be kept.</p>
      <div className="grid grid-cols-3 md:grid-cols-4 gap-3 mb-4">
        {previews.map((url, idx) => (
          <button
            key={idx}
            onClick={() => toggle(idx)}
            className={`relative rounded-lg border overflow-hidden transition ${
              selected.includes(idx) ? 'border-red-500 ring-2 ring-red-500' : 'border-gray-200 hover:border-blue-400'
            }`}
          >
            <img src={url} alt={`Page ${idx + 1}`} className="w-full h-28 object-cover" />
            {selected.includes(idx) && (
              <div className="absolute inset-0 bg-red-500/20 flex items-center justify-center">
                <Trash2 className="w-6 h-6 text-red-600" />
              </div>
            )}
            <span className="absolute bottom-1 left-1 text-[10px] bg-black/50 text-white px-1 rounded">{idx + 1}</span>
          </button>
        ))}
      </div>
      <button
        onClick={() => onRun(selected)}
        disabled={processing || selected.length === 0}
        className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 text-white font-medium rounded-lg transition flex items-center justify-center gap-2"
      >
        {processing && <Loader2 className="w-4 h-4 animate-spin" />}
        Delete {selected.length} page{selected.length > 1 ? 's' : ''}
      </button>
    </>
  );
}

function SortPanel({ processing, onRun, previews }: { processing: boolean; onRun: (pages: number[]) => void; previews: string[] }) {
  const [order, setOrder] = useState<number[]>(previews.map((_, i) => i));

  useEffect(() => {
    setOrder(previews.map((_, i) => i));
  }, [previews]);

  const move = (from: number, to: number) => {
    const next = [...order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setOrder(next);
  };

  const keep = order.filter((_, idx) => idx < previews.length);

  return (
    <>
      <p className="text-gray-600 mb-4">Drag pages to reorder, then download.</p>
      <div className="grid grid-cols-3 md:grid-cols-4 gap-3 mb-4">
        {keep.map((origIdx, pos) => (
          <div key={origIdx} className="relative rounded-lg border border-gray-200 overflow-hidden bg-white">
            <img src={previews[origIdx]} alt={`Page ${origIdx + 1}`} className="w-full h-24 object-cover" />
            <div className="flex items-center justify-between px-2 py-1 bg-gray-50">
              <span className="text-xs text-gray-600">Page {origIdx + 1}</span>
              <div className="flex gap-1">
                <button
                  disabled={pos === 0}
                  onClick={() => move(pos, pos - 1)}
                  className="text-xs px-1.5 py-0.5 bg-gray-200 hover:bg-gray-300 rounded disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  disabled={pos === keep.length - 1}
                  onClick={() => move(pos, pos + 1)}
                  className="text-xs px-1.5 py-0.5 bg-gray-200 hover:bg-gray-300 rounded disabled:opacity-30"
                >
                  ↓
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={() => {
          const toDelete = previews.map((_, i) => i).filter((i) => !keep.includes(i));
          onRun([...toDelete, ...keep.filter((_, idx) => idx >= previews.length)]);
        }}
        disabled={processing}
        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-medium rounded-lg transition flex items-center justify-center gap-2"
      >
        {processing && <Loader2 className="w-4 h-4 animate-spin" />}
        Download Reordered PDF
      </button>
    </>
  );
}

function RotatePanel({ processing, onRun }: { processing: boolean; onRun: (deg: number) => void }) {
  const [deg, setDeg] = useState(90);
  return (
    <>
      <p className="text-gray-600 mb-4">Rotate all pages by a chosen angle.</p>
      <div className="flex items-center gap-4 mb-4">
        {[90, 180, 270].map((d) => (
          <button
            key={d}
            onClick={() => setDeg(d)}
            className={`px-4 py-2 rounded-lg border transition ${
              deg === d ? 'border-blue-500 bg-blue-50 text-blue-600' : 'border-gray-200 hover:border-blue-400'
            }`}
          >
            {d}°
          </button>
        ))}
      </div>
      <button
        onClick={() => onRun(deg)}
        disabled={processing}
        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-medium rounded-lg transition flex items-center justify-center gap-2"
      >
        {processing && <Loader2 className="w-4 h-4 animate-spin" />}
        Rotate {deg}°
      </button>
    </>
  );
}

function PdfToJpgPanel({ processing, onRun, count }: { processing: boolean; onRun: () => void; count: number }) {
  return (
    <>
      <p className="text-gray-600 mb-4">Convert each PDF page to a JPG image.</p>
      <button
        onClick={onRun}
        disabled={processing || count === 0}
        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-medium rounded-lg transition flex items-center justify-center gap-2"
      >
        {processing && <Loader2 className="w-4 h-4 animate-spin" />}
        Download {count} JPG{count > 1 ? 's' : ''}
      </button>
    </>
  );
}

