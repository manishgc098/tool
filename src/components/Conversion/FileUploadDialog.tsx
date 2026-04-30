import { useState, useRef } from 'react';
import { Upload, X, Loader2, FileText } from 'lucide-react';
import { conversionApi } from '@/services/conversionApi';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  conversionType: string;
  accept: string;
  title: string;
}

export default function FileUploadDialog({ isOpen, onClose, conversionType, accept, title }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files[0];
    if (dropped) setFile(dropped);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) setFile(selected);
  };

  const handleConvert = async () => {
    if (!file) return;
    setConverting(true);
    setError(null);

    try {
      switch (conversionType) {
        case 'pdf-to-word':
          await conversionApi.pdfToWord(file);
          break;
        case 'word-to-pdf':
          await conversionApi.wordToPdf(file);
          break;
        case 'pdf-to-excel':
          await conversionApi.pdfToExcel(file);
          break;
        case 'excel-to-pdf':
          await conversionApi.excelToPdf(file);
          break;
        case 'pdf-to-ppt':
          await conversionApi.pdfToPpt(file);
          break;
        case 'ppt-to-pdf':
          await conversionApi.pptToPdf(file);
          break;
        case 'image-to-word':
          await conversionApi.imageToWord(file);
          break;
        case 'image-to-excel':
          await conversionApi.imageToExcel(file);
          break;
        case 'smart-translation':
          await conversionApi.smartTranslation(file);
          break;
        default:
          throw new Error('Unknown conversion type');
      }
      onClose();
      setFile(null);
    } catch (err) {
      setError('Conversion failed. Please try again.');
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-gray-200 dark:border-slate-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className="border-2 border-dashed border-gray-300 dark:border-slate-600 rounded-lg p-8 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-slate-700 transition"
        >
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            onChange={handleFileSelect}
            className="hidden"
          />
          {file ? (
            <div className="flex items-center justify-center gap-2">
              <FileText className="w-6 h-6 text-blue-600" />
              <span className="text-sm text-gray-700 dark:text-gray-300 truncate max-w-[200px]">{file.name}</span>
            </div>
          ) : (
            <>
              <Upload className="w-10 h-10 text-gray-400 mx-auto mb-2" />
              <p className="text-sm text-gray-600 dark:text-gray-400">Drop file here or click to browse</p>
            </>
          )}
        </div>

        {error && (
          <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>
        )}

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-200 dark:hover:bg-slate-600 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleConvert}
            disabled={!file || converting}
            className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-300 dark:disabled:bg-slate-600 text-white rounded-lg transition flex items-center justify-center gap-2"
          >
            {converting && <Loader2 className="w-4 h-4 animate-spin" />}
            {converting ? 'Converting...' : 'Convert'}
          </button>
        </div>
      </div>
    </div>
  );
}
