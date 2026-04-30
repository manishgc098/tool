import { useCallback, useRef, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Webcam from 'react-webcam';
import { CloudUpload, Camera, X, FileText, Image, FileSpreadsheet, PenTool } from 'lucide-react';
import { useDocumentStore } from '@/store/documentStore';
import { pdfFileToImages } from '@/utils/pdfToImages';

export default function Dropzone() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const addPage = useDocumentStore((s) => s.addPage);
  const [cameraOpen, setCameraOpen] = useState(searchParams.get('camera') === '1');
  const [converting, setConverting] = useState(false);
  const webcamRef = useRef<Webcam>(null);

  const handleFiles = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        if (file.type === 'application/pdf') {
          setConverting(true);
          try {
            const images = await pdfFileToImages(file);
            images.forEach((url, idx) => {
              addPage({ id: crypto.randomUUID(), imageUrl: url, name: `${file.name} (page ${idx + 1})` });
            });
          } catch (e) {
            console.error('PDF conversion failed:', e);
            alert('Failed to convert PDF. The file may be corrupted or password-protected.');
          }
          setConverting(false);
        } else {
          const url = URL.createObjectURL(file);
          addPage({ id: crypto.randomUUID(), imageUrl: url, name: file.name });
        }
      }
      if (files.length) navigate('/editor');
    },
    [addPage, navigate]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: handleFiles,
    accept: {
      'image/*': ['.png', '.jpg', '.jpeg', '.webp'],
      'application/pdf': ['.pdf'],
    },
  });

  const capture = useCallback(() => {
    const imageSrc = webcamRef.current?.getScreenshot();
    if (imageSrc) {
      addPage({ id: crypto.randomUUID(), imageUrl: imageSrc, name: `capture_${Date.now()}.jpg` });
      navigate('/editor');
    }
  }, [addPage, navigate]);

  return (
    <div className="flex flex-col items-center flex-1 px-4 py-10 bg-white dark:bg-slate-850">
      {/* Hero */}
      <div className="text-center mb-10">
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-gray-900 dark:text-white mb-3">
          AVENUE SCANNER
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg">All in one tool.</p>
      </div>

      {!cameraOpen ? (
        <div className="w-full max-w-2xl">
          <div
            {...getRootProps()}
            className={`w-full h-64 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all ${
              isDragActive
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                : 'border-gray-300 dark:border-slate-600 bg-gray-50 dark:bg-slate-800 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-slate-700/50'
            }`}
          >
            <input {...getInputProps()} />
            {converting ? (
              <>
                <div className="w-12 h-12 border-4 border-blue-200 dark:border-blue-800 border-t-blue-600 rounded-full animate-spin mb-3" />
                <p className="text-gray-600 dark:text-gray-300 font-medium">Converting PDF pages...</p>
              </>
            ) : (
              <>
                <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mb-4">
                  <CloudUpload className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                </div>
                <p className="text-gray-600 dark:text-gray-300 font-medium text-lg mb-1">Drag and drop your files here</p>
                <p className="text-gray-400 dark:text-gray-500 text-sm">or <span className="text-blue-600 dark:text-blue-400 font-medium">click to browse</span> from your computer</p>
                <div className="flex items-center gap-2 mt-4">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setCameraOpen(true);
                      setSearchParams({ camera: '1' });
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 hover:border-blue-400 text-gray-700 dark:text-gray-200 text-sm rounded-lg transition shadow-sm"
                  >
                    <Camera className="w-4 h-4" />
                    Use Camera
                  </button>
                </div>
                <p className="text-gray-400 dark:text-gray-500 text-xs mt-3">Supports JPG, PNG, WEBP, PDF</p>
              </>
            )}
          </div>

          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-4">
            <FeatureCard icon={<FileText className="w-5 h-5 text-blue-600" />} title="PDF to Word" desc="Convert PDF to editable Word" />
            <FeatureCard icon={<Image className="w-5 h-5 text-emerald-600" />} title="Image to PDF" desc="Combine images into PDF" />
            <FeatureCard icon={<FileSpreadsheet className="w-5 h-5 text-amber-600" />} title="PDF to Excel" desc="Extract tables to Excel" />
            <FeatureCard icon={<PenTool className="w-5 h-5 text-purple-600" />} title="PDF Signature" desc="Sign PDFs electronically" />
          </div>
        </div>
      ) : (
        <div className="w-full max-w-xl">
          <div className="relative rounded-xl overflow-hidden border border-gray-300 dark:border-slate-600 bg-black">
            <Webcam ref={webcamRef} screenshotFormat="image/jpeg" className="w-full h-auto" videoConstraints={{ facingMode: 'environment' }} />
            <button
              onClick={() => {
                setCameraOpen(false);
                setSearchParams({});
              }}
              className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-black/70 rounded-full text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={capture}
            className="w-full mt-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition shadow-lg"
          >
            Capture Document
          </button>
        </div>
      )}
    </div>
  );
}

function FeatureCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3 p-4 rounded-xl border border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 hover:border-blue-200 dark:hover:border-slate-600 transition cursor-pointer">
      <div className="mt-0.5">{icon}</div>
      <div>
        <p className="text-sm font-medium text-gray-900 dark:text-white">{title}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{desc}</p>
      </div>
    </div>
  );
}
