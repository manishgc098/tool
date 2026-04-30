import { useDocumentStore } from '@/store/documentStore';
import { Trash2, GripVertical } from 'lucide-react';

export default function PageThumbnails() {
  const { pages, activePageId, setActivePage, removePage, reorderPages } = useDocumentStore();

  return (
    <div className="flex-1 overflow-y-auto p-2 space-y-2">
      {pages.map((page, idx) => (
        <div
          key={page.id}
          draggable
          onDragStart={(e) => e.dataTransfer.setData('text/plain', String(idx))}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const from = Number(e.dataTransfer.getData('text/plain'));
            reorderPages(from, idx);
          }}
          onClick={() => setActivePage(page.id)}
          className={`group relative rounded-lg border overflow-hidden cursor-pointer transition ${
            activePageId === page.id
              ? 'border-blue-500 ring-1 ring-blue-500'
              : 'border-gray-200 dark:border-slate-600 hover:border-gray-400 dark:hover:border-slate-500'
          }`}
        >
          <img
            src={page.processedUrl || page.croppedUrl || page.imageUrl}
            alt={page.name}
            className="w-full h-28 object-cover bg-gray-100 dark:bg-slate-800"
          />
          <div className="absolute top-1 left-1">
            <GripVertical className="w-4 h-4 text-gray-500 dark:text-white/70 cursor-grab" />
          </div>
          <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[10px] px-2 py-0.5 truncate">
            {page.name}
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              removePage(page.id);
            }}
            className="absolute top-1 right-1 p-1 bg-red-600/80 hover:bg-red-500 rounded text-white opacity-0 group-hover:opacity-100 transition"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
