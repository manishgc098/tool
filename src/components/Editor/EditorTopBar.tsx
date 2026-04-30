import { useDocumentStore } from '@/store/documentStore';
import { useTheme } from '@/context/ThemeContext';
import {
  Check,
  Tag,
  Download,
  Printer,
  Share2,
  Save,
  Sun,
  Moon,
} from 'lucide-react';

type Tab = 'view' | 'annotate' | 'page' | 'convert';

interface Props {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  onAction: (action: string) => void;
}

export default function EditorTopBar({ activeTab, onTabChange, onAction }: Props) {
  const { title, setTitle, pages } = useDocumentStore();
  const { theme, toggle } = useTheme();

  const tabs: { key: Tab; label: string }[] = [
    { key: 'view', label: 'View' },
    { key: 'annotate', label: 'Annotate' },
    { key: 'page', label: 'Page' },
    { key: 'convert', label: 'Convert Format' },
  ];

  return (
    <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
      {/* Top row */}
      <div className="h-12 flex items-center justify-between px-4">
        {/* Left: title */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-transparent text-sm font-semibold text-gray-900 dark:text-white outline-none border-b border-transparent hover:border-gray-300 focus:border-blue-500 transition px-1 py-0.5 max-w-[200px] truncate"
            />
            <button className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition">
              <Tag className="w-3.5 h-3.5" />
            </button>
            <Check className="w-4 h-4 text-emerald-500" />
          </div>
        </div>

        {/* Center: tabs */}
        <div className="hidden md:flex items-center gap-0">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition ${
                activeTab === tab.key
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Right: actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => onAction('download')}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-md transition"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
          <button
            onClick={() => onAction('print')}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-md transition"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          <button
            onClick={() => onAction('share')}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-md transition"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
          <button
            onClick={() => onAction('save')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded-md transition"
          >
            <Save className="w-4 h-4" />
            Save
          </button>
          <button
            onClick={toggle}
            className="p-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-md transition"
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Second row: page stats */}
      <div className="h-9 flex items-center justify-between px-4 bg-gray-50 dark:bg-slate-800/50 border-t border-gray-100 dark:border-slate-700/50">
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <span>{pages.length} page{pages.length > 1 ? 's' : ''}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500 dark:text-gray-400">100%</span>
        </div>
      </div>
    </div>
  );
}
