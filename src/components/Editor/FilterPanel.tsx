import { useDocumentStore } from '@/store/documentStore';

export default function FilterPanel() {
  const { filterSettings, updateFilters } = useDocumentStore();

  return (
    <div className="space-y-3">
      <div>
        <label className="flex justify-between text-xs text-slate-400 mb-1">
          <span>Brightness</span>
          <span>{filterSettings.brightness}</span>
        </label>
        <input
          type="range"
          min="-50"
          max="50"
          value={filterSettings.brightness}
          onChange={(e) => updateFilters({ brightness: Number(e.target.value) })}
          className="w-full accent-blue-500"
        />
      </div>

      <div>
        <label className="flex justify-between text-xs text-slate-400 mb-1">
          <span>Contrast</span>
          <span>{filterSettings.contrast}</span>
        </label>
        <input
          type="range"
          min="-50"
          max="50"
          value={filterSettings.contrast}
          onChange={(e) => updateFilters({ contrast: Number(e.target.value) })}
          className="w-full accent-blue-500"
        />
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">Grayscale</span>
        <button
          onClick={() => updateFilters({ grayscale: !filterSettings.grayscale })}
          className={`w-10 h-5 rounded-full relative transition ${filterSettings.grayscale ? 'bg-blue-600' : 'bg-slate-600'}`}
        >
          <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${filterSettings.grayscale ? 'translate-x-5' : ''}`} />
        </button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">Magic Color</span>
        <button
          onClick={() => updateFilters({ magicColor: !filterSettings.magicColor })}
          className={`w-10 h-5 rounded-full relative transition ${filterSettings.magicColor ? 'bg-blue-600' : 'bg-slate-600'}`}
        >
          <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${filterSettings.magicColor ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    </div>
  );
}
