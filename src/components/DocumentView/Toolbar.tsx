import { useState } from 'react';
import { useDocumentStore } from '@/store/documentStore';
import { useOCR } from '@/hooks/useOCR';
import { exportToPDF, downloadBlob } from '@/utils/pdfUtils';
import FilterPanel from '../Editor/FilterPanel';
import {
  Type,
  Copy,
  FileDown,
  ImageDown,
  FileText,
  Highlighter,
  PenLine,
  Download,
  Sparkles,
  Loader2,
} from 'lucide-react';

interface Props {
  pageId: string;
}

export default function Toolbar(_props: Props) {
  const { pages, activePageId, updatePage } = useDocumentStore();
  const { recognize, isProcessing, progress } = useOCR();
  const [ocrText, setOcrText] = useState('');
  const [showOCR, setShowOCR] = useState(false);
  const [, setShowAnnotate] = useState(false);
  const [activeTool, setActiveTool] = useState<'highlight' | 'draw' | 'text' | null>(null);

  const activePage = pages.find((p) => p.id === activePageId);

  const runOCR = async () => {
    if (!activePage) return;
    const text = await recognize(activePage.processedUrl || activePage.croppedUrl || activePage.imageUrl);
    setOcrText(text);
    updatePage(activePage.id, { ocrText: text });
    setShowOCR(true);
  };

  const exportPDF = async () => {
    const imgs = pages.map((p) => p.processedUrl || p.croppedUrl || p.imageUrl);
    const blob = await exportToPDF(imgs, useDocumentStore.getState().title);
    downloadBlob(blob, `${useDocumentStore.getState().title}.pdf`);
  };

  const exportImage = (format: 'image/jpeg' | 'image/png') => {
    if (!activePage) return;
    const img = activePage.processedUrl || activePage.croppedUrl || activePage.imageUrl;
    const a = document.createElement('a');
    a.href = img;
    a.download = `${activePage.name}.${format === 'image/jpeg' ? 'jpg' : 'png'}`;
    a.click();
  };

  return (
    <div className="p-3 space-y-4">
      <div>
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Filters</h3>
        <FilterPanel />
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">OCR</h3>
        <button
          onClick={runOCR}
          disabled={isProcessing}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-slate-650 hover:bg-slate-600 text-white text-sm rounded-md transition disabled:opacity-50"
        >
          {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
          {isProcessing ? `${progress}%` : 'Extract Text'}
        </button>

        {showOCR && (
          <div className="mt-2">
            <textarea
              value={ocrText}
              readOnly
              className="w-full h-24 bg-slate-800 border border-slate-600 rounded-md p-2 text-xs text-slate-200 resize-none"
            />
            <button
              onClick={() => navigator.clipboard.writeText(ocrText)}
              className="mt-1 flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
        )}
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Annotate</h3>
        <div className="flex gap-2">
          <ToolButton
            active={activeTool === 'highlight'}
            onClick={() => { setActiveTool('highlight'); setShowAnnotate(true); }}
            icon={<Highlighter className="w-4 h-4" />}
            label="Highlight"
          />
          <ToolButton
            active={activeTool === 'draw'}
            onClick={() => { setActiveTool('draw'); setShowAnnotate(true); }}
            icon={<PenLine className="w-4 h-4" />}
            label="Draw"
          />
          <ToolButton
            active={activeTool === 'text'}
            onClick={() => { setActiveTool('text'); setShowAnnotate(true); }}
            icon={<Type className="w-4 h-4" />}
            label="Text"
          />
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Export</h3>
        <div className="space-y-2">
          <button
            onClick={exportPDF}
            className="w-full flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-md transition"
          >
            <FileDown className="w-4 h-4" />
            Download PDF
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => exportImage('image/jpeg')}
              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-slate-650 hover:bg-slate-600 text-white text-sm rounded-md transition"
            >
              <ImageDown className="w-4 h-4" /> JPG
            </button>
            <button
              onClick={() => exportImage('image/png')}
              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-slate-650 hover:bg-slate-600 text-white text-sm rounded-md transition"
            >
              <Download className="w-4 h-4" /> PNG
            </button>
          </div>
          <button
            disabled
            className="w-full flex items-center gap-2 px-3 py-2 bg-slate-800 text-slate-500 text-sm rounded-md cursor-not-allowed"
          >
              <Sparkles className="w-4 h-4" />
              Word / Excel (Pro)
          </button>
        </div>
      </div>
    </div>
  );
}

function ToolButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-1 px-2 py-2 rounded-md text-xs transition ${
        active ? 'bg-blue-600 text-white' : 'bg-slate-650 text-slate-300 hover:bg-slate-600'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
