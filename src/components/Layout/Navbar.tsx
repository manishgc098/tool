import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocumentStore } from '@/store/documentStore';
import { useTheme } from '@/context/ThemeContext';
import FileUploadDialog from '../Conversion/FileUploadDialog';
import {
  ChevronDown,
  Languages,
  BookOpen,
  FileText,
  CreditCard,
  Smartphone,
  Image,
  Type,
  FileSpreadsheet,
  Presentation,
  FileUp,
  FileDown,
  Merge,
  Split,
  Trash2,
  ArrowUpDown,
  RotateCcw,
  PenTool,
  Droplets,
  Lock,
  Sun,
  Moon,
} from 'lucide-react';

interface DropdownItem {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
}

interface DropdownMenu {
  label: string;
  items: DropdownItem[];
}

interface ConversionDialog {
  isOpen: boolean;
  type: string;
  accept: string;
  title: string;
}

export default function Navbar() {
  const navigate = useNavigate();
  const { pages } = useDocumentStore();
  const { theme, toggle: toggleTheme } = useTheme();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [conversionDialog, setConversionDialog] = useState<ConversionDialog>({
    isOpen: false,
    type: '',
    accept: '',
    title: '',
  });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNav = (path: string) => {
    navigate(path);
    setOpenDropdown(null);
  };

  const openConversion = (type: string, accept: string, title: string) => {
    setConversionDialog({ isOpen: true, type, accept, title });
    setOpenDropdown(null);
  };

  const showSoon = () => alert('Coming soon — backend conversion required.');

  const features: DropdownItem[] = [
    { icon: <Languages className="w-4 h-4" />, label: 'Smart Translation', onClick: () => openConversion('smart-translation', 'image/*', 'Smart Translation') },
    { icon: <Type className="w-4 h-4" />, label: 'Image to Word', onClick: () => openConversion('image-to-word', 'image/*', 'Image to Word') },
    { icon: <FileSpreadsheet className="w-4 h-4" />, label: 'Image to Excel', onClick: () => openConversion('image-to-excel', 'image/*', 'Image to Excel') },
  ];

  const converter: DropdownItem[] = [
    { icon: <FileDown className="w-4 h-4" />, label: 'PDF to Word', onClick: () => openConversion('pdf-to-word', '.pdf', 'PDF to Word') },
    { icon: <FileUp className="w-4 h-4" />, label: 'Word to PDF', onClick: () => openConversion('word-to-pdf', '.docx,.doc', 'Word to PDF') },
    { icon: <FileText className="w-4 h-4" />, label: 'Image to Text', onClick: () => handleNav('/editor') },
    { icon: <FileSpreadsheet className="w-4 h-4" />, label: 'PDF to Excel', onClick: () => openConversion('pdf-to-excel', '.pdf', 'PDF to Excel') },
    { icon: <FileSpreadsheet className="w-4 h-4" />, label: 'Excel to PDF', onClick: () => openConversion('excel-to-pdf', '.xlsx,.xls', 'Excel to PDF') },
    { icon: <Presentation className="w-4 h-4" />, label: 'PDF to PPT', onClick: () => openConversion('pdf-to-ppt', '.pdf', 'PDF to PowerPoint') },
    { icon: <Presentation className="w-4 h-4" />, label: 'PPT to PDF', onClick: () => openConversion('ppt-to-pdf', '.pptx,.ppt', 'PowerPoint to PDF') },
    { icon: <Image className="w-4 h-4" />, label: 'PDF to JPG', onClick: () => handleNav('/pdf-tools?tool=pdf-to-jpg') },
    { icon: <Image className="w-4 h-4" />, label: 'Image to PDF', onClick: () => handleNav('/editor') },
  ];

  const pdfTools: DropdownItem[] = [
    { icon: <Merge className="w-4 h-4" />, label: 'Merge PDF', onClick: () => handleNav('/pdf-tools?tool=merge') },
    { icon: <Split className="w-4 h-4" />, label: 'Split PDF', onClick: () => handleNav('/pdf-tools?tool=split') },
    { icon: <Trash2 className="w-4 h-4" />, label: 'Delete PDF Pages', onClick: () => handleNav('/pdf-tools?tool=delete') },
    { icon: <ArrowUpDown className="w-4 h-4" />, label: 'Sort PDF Pages', onClick: () => handleNav('/pdf-tools?tool=sort') },
    { icon: <RotateCcw className="w-4 h-4" />, label: 'Rotate PDF', onClick: () => handleNav('/pdf-tools?tool=rotate') },
    { icon: <PenTool className="w-4 h-4" />, label: 'PDF Signature', onClick: showSoon },
    { icon: <Droplets className="w-4 h-4" />, label: 'PDF Watermark', onClick: showSoon },
    { icon: <Lock className="w-4 h-4" />, label: 'PDF Password', onClick: showSoon },
  ];

  const dropdowns: DropdownMenu[] = [
    { label: 'Features', items: features },
    { label: 'Converter', items: converter },
    { label: 'PDF Tools', items: pdfTools },
  ];

  const toggleDropdown = (label: string) => {
    setOpenDropdown(openDropdown === label ? null : label);
  };

  return (
    <>
      <nav ref={dropdownRef} className="h-14 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700 flex items-center justify-between px-6 shrink-0 relative z-50">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => handleNav('/')}>
            <img src="/avenue-logo.png" alt="Avenue Scanner" className="h-7 w-auto" />
            <div className="flex items-baseline">
              <span className="font-bold text-xl tracking-tight" style={{ color: '#3b4db8' }}>Avenue</span>
              <span className="font-bold text-xl tracking-tight text-gray-900 dark:text-white ml-1">Scanner</span>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-1">
            {dropdowns.map((dd) => (
              <div key={dd.label} className="relative">
                <button
                  onClick={() => toggleDropdown(dd.label)}
                  className={`flex items-center gap-1 px-3 py-1.5 text-sm rounded-md transition ${
                    openDropdown === dd.label
                      ? 'text-blue-600 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400'
                      : 'text-gray-700 dark:text-gray-300 hover:text-blue-600 hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {dd.label}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === dd.label ? 'rotate-180' : ''}`} />
                </button>

                {openDropdown === dd.label && (
                  <div className="absolute top-full left-0 pt-1">
                    <div className="w-56 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg shadow-xl py-2">
                      {dd.items.map((item, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            item.onClick?.();
                            setOpenDropdown(null);
                          }}
                          className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-slate-700 hover:text-blue-600 dark:hover:text-blue-400 transition text-left"
                        >
                          <span className="text-gray-400 dark:text-gray-500">{item.icon}</span>
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {pages.length > 0 && (
            <>
              <button
                onClick={() => handleNav('/editor')}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 text-sm text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 rounded-md transition"
              >
                <FileText className="w-4 h-4" />
                Editor
              </button>
              <button
                onClick={() => handleNav('/collage')}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 text-sm text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 rounded-md transition"
              >
                <Image className="w-4 h-4" />
                Collage
              </button>
            </>
          )}
          <button
            onClick={toggleTheme}
            className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-md transition"
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-md transition">
            <Languages className="w-4 h-4" />
            English
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </nav>

      <FileUploadDialog
        isOpen={conversionDialog.isOpen}
        onClose={() => setConversionDialog({ ...conversionDialog, isOpen: false })}
        conversionType={conversionDialog.type}
        accept={conversionDialog.accept}
        title={conversionDialog.title}
      />
    </>
  );
}
