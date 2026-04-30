import { useState, useRef } from 'react';
import { useDocumentStore } from '@/store/documentStore';
import { exportToPDF, downloadBlob } from '@/utils/pdfUtils';
import Canvas, { type CanvasHandle } from './Canvas';
import PageThumbnails from './PageThumbnails';
import EditorTopBar from '../Editor/EditorTopBar';
import {
  Crop,
  Wand2,
  Type,
  Eraser,
  Camera,
  Sparkles,
} from 'lucide-react';

type EditorTab = 'view' | 'annotate' | 'page' | 'convert';
type ToolMode = 'none' | 'crop' | 'filter' | 'editText' | 'smart' | 'erase';

export default function DocumentWorkspace() {
  const { pages, activePageId, setActivePage, title } = useDocumentStore();
  const activePage = pages.find((p) => p.id === activePageId);
  const pageIndex = pages.findIndex((p) => p.id === activePageId);
  const canvasRef = useRef<CanvasHandle>(null);
  const [tab, setTab] = useState<EditorTab>('view');
  const [toolMode, setToolMode] = useState<ToolMode>('none');

  if (pages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-400 dark:text-slate-400 bg-white dark:bg-slate-850">
        No pages. Upload images from the home page.
      </div>
    );
  }

  const handleAction = (action: string) => {
    switch (action) {
      case 'download':
        handleDownload();
        break;
      case 'print':
        window.print();
        break;
      case 'share':
        alert('Share feature coming soon');
        break;
      case 'save':
        handleDownload();
        break;
    }
  };

  const handleDownload = async () => {
    const imgs = pages.map((p) => p.processedUrl || p.croppedUrl || p.imageUrl);
    const blob = await exportToPDF(imgs, title);
    downloadBlob(blob, `${title}.pdf`);
  };

  const toggleTool = (t: ToolMode) => {
    const next = toolMode === t ? 'none' : t;
    setToolMode(next);
    canvasRef.current?.setToolMode(next);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-slate-850">
      <EditorTopBar activeTab={tab} onTabChange={setTab} onAction={handleAction} />

      <div className="flex-1 flex overflow-hidden">
        {/* Left sidebar */}
        <aside className="w-52 border-r border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-750 flex flex-col shrink-0">
          <div className="h-10 border-b border-gray-200 dark:border-slate-700 flex items-center px-3 shrink-0">
            <span className="text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wider">Thumbnails</span>
          </div>
          <PageThumbnails />
        </aside>

        {/* Main canvas area */}
        <main className="flex-1 flex flex-col min-w-0">
          {/* Top toolbar with editing tools */}
          <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700 px-4 py-2 flex items-center gap-1 overflow-x-auto">
            <ToolButton active={toolMode === 'crop'} onClick={() => toggleTool('crop')} icon={<Crop className="w-4 h-4" />} label="Crop" />
            <ToolButton active={toolMode === 'filter'} onClick={() => toggleTool('filter')} icon={<Sparkles className="w-4 h-4" />} label="Filter" />
            <ToolButton active={toolMode === 'editText'} onClick={() => toggleTool('editText')} icon={<Type className="w-4 h-4" />} label="Edit Text" />
            <ToolButton active={toolMode === 'smart'} onClick={() => toggleTool('smart')} icon={<Wand2 className="w-4 h-4" />} label="Smart" />
            <ToolButton active={toolMode === 'erase'} onClick={() => toggleTool('erase')} icon={<Eraser className="w-4 h-4" />} label="Erase" />
            <div className="w-px h-6 bg-gray-200 dark:bg-slate-700 mx-1" />
            <ToolButton active={false} onClick={() => alert('Retake not available')} icon={<Camera className="w-4 h-4" />} label="Retake" />
          </div>

          {/* Canvas */}
          {activePage ? (
            <Canvas
              ref={canvasRef}
              page={activePage}
              pageIndex={pageIndex}
              totalPages={pages.length}
              onPrev={() => {
                if (pageIndex > 0) setActivePage(pages[pageIndex - 1].id);
              }}
              onNext={() => {
                if (pageIndex < pages.length - 1) setActivePage(pages[pageIndex + 1].id);
              }}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-400 dark:text-slate-500">Select a page</div>
          )}
        </main>
      </div>
    </div>
  );
}

function ToolButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition whitespace-nowrap ${
        active
          ? 'bg-blue-600 text-white'
          : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
