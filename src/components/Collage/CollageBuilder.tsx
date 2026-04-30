import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useDocumentStore } from '@/store/documentStore';
import { exportToPDF, downloadBlob } from '@/utils/pdfUtils';
import {
  LayoutGrid,
  Columns,
  Rows,
  Download,
  FileDown,
  SlidersHorizontal,
  Palette,
  RectangleHorizontal,
  Square,
  Maximize,
  Move,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Trash2,
  Copy,
  Grid3X3,
  Type,
  Image as ImageIcon,
  ChevronDown,
  Layers,
  Lock,
  Unlock,
  FlipHorizontal,
  FlipVertical,
  Sun,
  Contrast,
} from 'lucide-react';

type PaperSize = 'A4' | 'A5' | 'Letter' | 'Legal' | 'Square' | 'Instagram' | 'Custom';
type LayoutType = 'free' | 'grid' | 'masonry' | 'pile' | 'strip';

interface PaperConfig {
  name: string;
  width: number;
  height: number;
  unit: 'px';
}

type FitMode = 'contain' | 'cover';

interface CollageImage {
  id: string;
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  brightness: number;
  contrast: number;
  locked: boolean;
  zIndex: number;
  fit: FitMode;
}

const PAPER_SIZES: Record<PaperSize, PaperConfig> = {
  A4: { name: 'A4', width: 794, height: 1123, unit: 'px' },
  A5: { name: 'A5', width: 559, height: 794, unit: 'px' },
  Letter: { name: 'Letter', width: 816, height: 1056, unit: 'px' },
  Legal: { name: 'Legal', width: 816, height: 1344, unit: 'px' },
  Square: { name: 'Square', width: 800, height: 800, unit: 'px' },
  Instagram: { name: 'Instagram', width: 1080, height: 1080, unit: 'px' },
  Custom: { name: 'Custom', width: 800, height: 600, unit: 'px' },
};

export default function CollageBuilder() {
  const { pages, removePage } = useDocumentStore();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [images, setImages] = useState<CollageImage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [paperSize, setPaperSize] = useState<PaperSize>('A4');
  const [layout, setLayout] = useState<LayoutType>('free');
  const [bgColor, setBgColor] = useState<string | 'transparent'>('#ffffff');
  const [bgImage, setBgImage] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [gap, setGap] = useState(16);
  const [borderRadius, setBorderRadius] = useState(8);
  const [borderWidth, setBorderWidth] = useState(0);
  const [borderColor, setBorderColor] = useState('#000000');
  const [showGrid, setShowGrid] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [gridSize, setGridSize] = useState(20);
  const [customWidth, setCustomWidth] = useState(800);
  const [customHeight, setCustomHeight] = useState(600);
  const [showSizeMenu, setShowSizeMenu] = useState(false);

  const paperConfig = useMemo(() => {
    if (paperSize === 'Custom') {
      return { ...PAPER_SIZES.Custom, width: customWidth, height: customHeight };
    }
    return PAPER_SIZES[paperSize];
  }, [paperSize, customWidth, customHeight]);

  // Initialize images from pages
  useEffect(() => {
    if (pages.length === 0) return;

    const newImages: CollageImage[] = pages.map((page, index) => {
      const src = page.processedUrl || page.croppedUrl || page.imageUrl;
      const cols = layout === 'grid' ? 2 : 1;
      const cellW = (paperConfig.width - gap * (cols + 1)) / cols;
      const cellH = (paperConfig.height - gap * 2) / 2;
      const aspect = page.imageWidth && page.imageHeight
        ? page.imageWidth / page.imageHeight
        : 1;

      let w = cellW - gap * 2;
      let h = w / aspect;
      if (h > cellH) {
        h = cellH;
        w = h * aspect;
      }

      return {
        id: `img-${index}-${Date.now()}`,
        src,
        x: gap + (index % cols) * (cellW + gap) + (cellW - w) / 2,
        y: gap + Math.floor(index / cols) * (cellH + gap) + (cellH - h) / 2,
        width: w,
        height: h,
        rotation: 0,
        opacity: 1,
        brightness: 1,
        contrast: 1,
        locked: false,
        zIndex: index,
        fit: 'contain' as FitMode,
      };
    });

    setImages(newImages);
  }, [pages]);

  // Apply layout
  const applyLayout = useCallback((layoutType: LayoutType) => {
    if (images.length === 0) return;

    const cols = layoutType === 'grid' ? 2 : layoutType === 'strip' ? 1 : 2;
    const rows = layoutType === 'strip' ? images.length : Math.ceil(images.length / cols);

    setImages(prev => prev.map((img, idx) => {
      if (img.locked) return img;

      const cellW = (paperConfig.width - gap * (cols + 1)) / cols;
      const cellH = layoutType === 'masonry'
        ? (paperConfig.height - gap * (rows + 1)) / Math.min(rows, 3)
        : (paperConfig.height - gap * (rows + 1)) / rows;

      const col = idx % cols;
      const row = Math.floor(idx / cols);

      const aspect = img.width / img.height;
      let w = cellW - gap;
      let h = w / aspect;
      if (h > cellH - gap) {
        h = cellH - gap;
        w = h * aspect;
      }

      return {
        ...img,
        x: gap + col * (cellW + gap) + (cellW - w) / 2,
        y: gap + row * (cellH + gap) + (cellH - h) / 2,
        width: w,
        height: h,
        rotation: layoutType === 'pile' ? (Math.random() - 0.5) * 20 : 0,
      };
    }));
  }, [images.length, paperConfig, gap]);

  // Drag handlers
  const handleMouseDown = useCallback((e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();

    const img = images.find(i => i.id === id);
    if (!img || img.locked) return;

    setSelectedId(id);

    const startX = e.clientX;
    const startY = e.clientY;
    const startImgX = img.x;
    const startImgY = img.y;

    const handleMouseMove = (moveE: MouseEvent) => {
      const dx = (moveE.clientX - startX) / zoom;
      const dy = (moveE.clientY - startY) / zoom;

      let newX = startImgX + dx;
      let newY = startImgY + dy;

      if (snapToGrid) {
        newX = Math.round(newX / gridSize) * gridSize;
        newY = Math.round(newY / gridSize) * gridSize;
      }

      setImages(prev => prev.map(i =>
        i.id === id ? { ...i, x: newX, y: newY } : i
      ));
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [images, zoom, snapToGrid, gridSize]);

  // Resize handler
  const handleResize = useCallback((id: string, delta: number) => {
    setImages(prev => prev.map(img => {
      if (img.id !== id || img.locked) return img;
      const newWidth = Math.max(50, img.width + delta);
      const newHeight = newWidth * (img.height / img.width);
      return { ...img, width: newWidth, height: newHeight };
    }));
  }, []);

  // Update image property
  const updateImage = useCallback((id: string, updates: Partial<CollageImage>) => {
    setImages(prev => prev.map(img =>
      img.id === id ? { ...img, ...updates } : img
    ));
  }, []);

  // Delete image
  const deleteImage = useCallback((id: string) => {
    setImages(prev => prev.filter(img => img.id !== id));
    if (selectedId === id) setSelectedId(null);
  }, [selectedId]);

  // Duplicate image
  const duplicateImage = useCallback((id: string) => {
    const img = images.find(i => i.id === id);
    if (!img) return;
    const newImg: CollageImage = {
      ...img,
      id: `${id}-copy-${Date.now()}`,
      x: img.x + 20,
      y: img.y + 20,
      zIndex: Math.max(...images.map(i => i.zIndex), 0) + 1,
    };
    setImages(prev => [...prev, newImg]);
    setSelectedId(newImg.id);
  }, [images]);

  // Bring to front
  const bringToFront = useCallback((id: string) => {
    const maxZ = Math.max(...images.map(i => i.zIndex), 0);
    updateImage(id, { zIndex: maxZ + 1 });
  }, [images, updateImage]);

  // Send to back
  const sendToBack = useCallback((id: string) => {
    const minZ = Math.min(...images.map(i => i.zIndex), 0);
    updateImage(id, { zIndex: minZ - 1 });
  }, [images, updateImage]);

  // Export collage
  const exportCollage = useCallback(async (format: 'png' | 'jpeg' | 'pdf' | 'svg') => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    canvas.width = paperConfig.width;
    canvas.height = paperConfig.height;

    // Background
    if (bgColor !== 'transparent') {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Background image
    if (bgImage) {
      const bg = new Image();
      bg.crossOrigin = 'anonymous';
      await new Promise<void>((res) => {
        bg.onload = () => {
          ctx.drawImage(bg, 0, 0, canvas.width, canvas.height);
          res();
        };
        bg.src = bgImage;
      });
    }

    // Sort by z-index
    const sortedImages = [...images].sort((a, b) => a.zIndex - b.zIndex);

    // Draw images
    for (const img of sortedImages) {
      const imageEl = new Image();
      imageEl.crossOrigin = 'anonymous';
      await new Promise<void>((res) => {
        imageEl.onload = () => {
          ctx.save();
          ctx.globalAlpha = img.opacity;
          ctx.filter = `brightness(${img.brightness}) contrast(${img.contrast})`;

          // Calculate aspect ratio based on fit mode
          const imgAspect = imageEl.naturalWidth / imageEl.naturalHeight;
          const boxAspect = img.width / img.height;
          let drawW = img.width;
          let drawH = img.height;
          if (img.fit === 'contain') {
            // Show full image, may have empty space
            if (imgAspect > boxAspect) {
              drawH = img.width / imgAspect;
            } else {
              drawW = img.height * imgAspect;
            }
          } else {
            // cover mode: fill box, may crop image
            if (imgAspect > boxAspect) {
              drawW = img.height * imgAspect;
              drawH = img.height;
            } else {
              drawH = img.width / imgAspect;
              drawW = img.width;
            }
          }

          ctx.translate(img.x + img.width / 2, img.y + img.height / 2);
          ctx.rotate((img.rotation * Math.PI) / 180);

          // Rounded corners
          if (borderRadius > 0) {
            ctx.beginPath();
            roundRectPath(ctx, -img.width / 2, -img.height / 2, img.width, img.height, borderRadius);
            ctx.clip();
          }

          ctx.drawImage(imageEl, -drawW / 2, -drawH / 2, drawW, drawH);

          // Border
          if (borderWidth > 0) {
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = borderWidth;
            if (borderRadius > 0) {
              roundRectPath(ctx, -img.width / 2 - borderWidth / 2, -img.height / 2 - borderWidth / 2,
                img.width + borderWidth, img.height + borderWidth, borderRadius);
            } else {
              ctx.rect(-img.width / 2 - borderWidth / 2, -img.height / 2 - borderWidth / 2,
                img.width + borderWidth, img.height + borderWidth);
            }
            ctx.stroke();
          }

          ctx.restore();
          res();
        };
        imageEl.src = img.src;
      });
    }

    if (format === 'pdf') {
      const blob = await exportToPDF([canvas.toDataURL('image/jpeg', 0.95)], 'collage');
      downloadBlob(blob, 'collage.pdf');
    } else {
      const link = document.createElement('a');
      link.download = `collage.${format}`;
      link.href = canvas.toDataURL(`image/${format}`, 0.95);
      link.click();
    }
  }, [images, paperConfig, bgColor, bgImage, borderRadius, borderWidth, borderColor]);

  // Clear all
  const clearAll = useCallback(() => {
    setImages([]);
    setSelectedId(null);
  }, []);

  const selectedImage = images.find(i => i.id === selectedId);

  if (pages.length === 0 && images.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400">
        No pages. Upload images from the home page first.
      </div>
    );
  }

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Main Canvas Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-slate-800">
        {/* Toolbar */}
        <header className="h-14 border-b border-slate-700 bg-slate-750 flex items-center px-4 gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-white">Collage Maker</span>
            <span className="text-xs text-slate-500">({images.length} images)</span>
          </div>

          <div className="flex-1" />

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 bg-slate-700 rounded-lg px-2 py-1">
            <button onClick={() => setZoom(z => Math.max(0.25, z - 0.1))} className="p-1 text-slate-400 hover:text-white">
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs text-slate-300 min-w-[40px] text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom(z => Math.min(2, z + 0.1))} className="p-1 text-slate-400 hover:text-white">
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Grid Toggle */}
          <button
            onClick={() => setShowGrid(!showGrid)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
              showGrid ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            }`}
          >
            <Grid3X3 className="w-4 h-4" />
            Grid
          </button>

          {/* Clear All */}
          <button
            onClick={clearAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-red-600/20 text-red-400 hover:bg-red-600/30 transition"
          >
            <Trash2 className="w-4 h-4" />
            Clear
          </button>

          {/* Export Dropdown */}
          <div className="relative group">
            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-blue-600 text-white hover:bg-blue-500 transition">
              <Download className="w-4 h-4" />
              Export
              <ChevronDown className="w-3 h-3" />
            </button>
            <div className="absolute right-0 top-full mt-1 w-32 bg-slate-800 border border-slate-700 rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition z-50">
              {(['png', 'jpeg', 'pdf'] as const).map(fmt => (
                <button
                  key={fmt}
                  onClick={() => exportCollage(fmt)}
                  className="w-full px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-700 hover:text-white transition uppercase"
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Canvas */}
        <div className="flex-1 overflow-auto p-8 flex items-center justify-center">
          <div
            ref={canvasRef}
            className="relative shadow-2xl"
            style={{
              width: paperConfig.width * zoom,
              height: paperConfig.height * zoom,
              backgroundColor: bgColor === 'transparent' ? '#1a1a2e' : bgColor,
              backgroundImage: bgImage ? `url(${bgImage})` : bgColor === 'transparent'
                ? 'repeating-linear-gradient(45deg, #1a1a2e 0, #1a1a2e 10px, #16162a 10px, #16162a 20px)'
                : 'none',
              backgroundSize: 'cover',
            }}
            onClick={() => setSelectedId(null)}
          >
            {/* Grid */}
            {showGrid && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage: `
                    linear-gradient(to right, rgba(255,255,255,0.1) 1px, transparent 1px),
                    linear-gradient(to bottom, rgba(255,255,255,0.1) 1px, transparent 1px)
                  `,
                  backgroundSize: `${gridSize * zoom}px ${gridSize * zoom}px`,
                }}
              />
            )}

            {/* Images */}
            {images.map(img => (
              <div
                key={img.id}
                className={`absolute cursor-move transition-shadow ${
                  selectedId === img.id ? 'ring-2 ring-blue-500 shadow-lg' : ''
                } ${img.locked ? 'cursor-not-allowed' : ''}`}
                style={{
                  left: img.x * zoom,
                  top: img.y * zoom,
                  width: img.width * zoom,
                  height: img.height * zoom,
                  zIndex: img.zIndex,
                  transform: `rotate(${img.rotation}deg)`,
                  opacity: img.opacity,
                }}
                onMouseDown={(e) => handleMouseDown(e, img.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(img.id);
                }}
              >
                <img
                  src={img.src}
                  alt=""
                  className={`w-full h-full object-${img.fit}`}
                  style={{
                    borderRadius: borderRadius * zoom,
                    border: borderWidth > 0 ? `${borderWidth * zoom}px solid ${borderColor}` : 'none',
                    filter: `brightness(${img.brightness}) contrast(${img.contrast})`,
                  }}
                  draggable={false}
                />

                {/* Selection handles */}
                {selectedId === img.id && !img.locked && (
                  <div className="pointer-events-none">
                    <div className="absolute -top-1 -left-1 w-3 h-3 bg-blue-500 rounded-full" />
                    <div className="absolute -top-1 -right-1 w-3 h-3 bg-blue-500 rounded-full" />
                    <div className="absolute -bottom-1 -left-1 w-3 h-3 bg-blue-500 rounded-full" />
                    <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-blue-500 rounded-full" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Sidebar */}
      <aside className="w-80 border-l border-slate-700 bg-slate-750 overflow-y-auto">
        <div className="p-4 space-y-6">
          {/* Paper Size */}
          <div className="relative">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Paper Size</h3>
            <button
              onClick={() => setShowSizeMenu(!showSizeMenu)}
              className="w-full flex items-center justify-between px-3 py-2 bg-slate-700 rounded-lg text-sm text-white hover:bg-slate-600 transition"
            >
              <span>{paperConfig.name} ({paperConfig.width}×{paperConfig.height})</span>
              <ChevronDown className={`w-4 h-4 transition ${showSizeMenu ? 'rotate-180' : ''}`} />
            </button>
            {showSizeMenu && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-20">
                {(Object.keys(PAPER_SIZES) as PaperSize[]).map(size => (
                  <button
                    key={size}
                    onClick={() => {
                      setPaperSize(size);
                      setShowSizeMenu(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-sm transition ${
                      paperSize === size ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {PAPER_SIZES[size].name}
                  </button>
                ))}
              </div>
            )}
            {paperSize === 'Custom' && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-slate-500">Width</label>
                  <input
                    type="number"
                    value={customWidth}
                    onChange={(e) => setCustomWidth(Number(e.target.value))}
                    className="w-full px-2 py-1 bg-slate-700 rounded text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Height</label>
                  <input
                    type="number"
                    value={customHeight}
                    onChange={(e) => setCustomHeight(Number(e.target.value))}
                    className="w-full px-2 py-1 bg-slate-700 rounded text-sm text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Layout */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Layout</h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'free', label: 'Free', icon: Move },
                { value: 'grid', label: 'Grid', icon: LayoutGrid },
                { value: 'masonry', label: 'Masonry', icon: RectangleHorizontal },
                { value: 'pile', label: 'Pile', icon: Layers },
                { value: 'strip', label: 'Strip', icon: Rows },
              ].map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  onClick={() => {
                    setLayout(value as LayoutType);
                    applyLayout(value as LayoutType);
                  }}
                  className={`flex flex-col items-center gap-1 px-3 py-2 rounded-lg text-xs transition ${
                    layout === value ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Background */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Background</h3>
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="bg"
                  checked={bgColor !== 'transparent'}
                  onChange={() => setBgColor('#ffffff')}
                  className="accent-blue-500"
                />
                <span className="text-sm text-slate-300">Solid Color</span>
              </label>
              {bgColor !== 'transparent' && (
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="w-full h-10 rounded cursor-pointer"
                />
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="bg"
                  checked={bgColor === 'transparent'}
                  onChange={() => setBgColor('transparent')}
                  className="accent-blue-500"
                />
                <span className="text-sm text-slate-300">Transparent</span>
              </label>
            </div>
          </div>

          {/* Spacing */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" /> Spacing
            </h3>
            <Range label="Gap" value={gap} min={0} max={64} onChange={setGap} />
            <Range label="Border Width" value={borderWidth} min={0} max={20} onChange={setBorderWidth} />
            <Range label="Border Radius" value={borderRadius} min={0} max={50} onChange={setBorderRadius} />
          </div>

          {/* Grid Settings */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Grid</h3>
            <label className="flex items-center gap-2 mb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={snapToGrid}
                onChange={(e) => setSnapToGrid(e.target.checked)}
                className="accent-blue-500"
              />
              <span className="text-sm text-slate-300">Snap to Grid</span>
            </label>
            <Range label="Grid Size" value={gridSize} min={10} max={100} step={10} onChange={setGridSize} />
          </div>

          {/* Selected Image Properties */}
          {selectedImage && (
            <div className="border-t border-slate-700 pt-4">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Image Properties</h3>

              {/* Position & Size */}
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div>
                  <label className="text-xs text-slate-500">X</label>
                  <input
                    type="number"
                    value={Math.round(selectedImage.x)}
                    onChange={(e) => updateImage(selectedImage.id, { x: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-slate-700 rounded text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Y</label>
                  <input
                    type="number"
                    value={Math.round(selectedImage.y)}
                    onChange={(e) => updateImage(selectedImage.id, { y: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-slate-700 rounded text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Width</label>
                  <input
                    type="number"
                    value={Math.round(selectedImage.width)}
                    onChange={(e) => updateImage(selectedImage.id, { width: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-slate-700 rounded text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Height</label>
                  <input
                    type="number"
                    value={Math.round(selectedImage.height)}
                    onChange={(e) => updateImage(selectedImage.id, { height: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-slate-700 rounded text-sm text-white"
                  />
                </div>
              </div>

              <Range
                label="Rotation"
                value={selectedImage.rotation}
                min={-180}
                max={180}
                onChange={(v) => updateImage(selectedImage.id, { rotation: v })}
              />
              <Range
                label="Opacity"
                value={selectedImage.opacity}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => updateImage(selectedImage.id, { opacity: v })}
              />
              <Range
                label="Brightness"
                value={selectedImage.brightness}
                min={0.5}
                max={2}
                step={0.05}
                onChange={(v) => updateImage(selectedImage.id, { brightness: v })}
              />
              <Range
                label="Contrast"
                value={selectedImage.contrast}
                min={0.5}
                max={2}
                step={0.05}
                onChange={(v) => updateImage(selectedImage.id, { contrast: v })}
              />

              {/* Fit Mode */}
              <div className="mb-3">
                <label className="text-xs text-slate-400 mb-2 block">Fit Mode</label>
                <div className="flex gap-2">
                  {(['contain', 'cover'] as const).map((fit) => (
                    <button
                      key={fit}
                      onClick={() => updateImage(selectedImage.id, { fit })}
                      className={`flex-1 px-3 py-2 rounded text-xs transition ${
                        selectedImage.fit === fit
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                      }`}
                    >
                      {fit === 'contain' ? 'Contain (Full Image)' : 'Cover (Fill Box)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button
                  onClick={() => updateImage(selectedImage.id, { locked: !selectedImage.locked })}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 bg-slate-700 rounded text-xs text-white hover:bg-slate-600"
                >
                  {selectedImage.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  {selectedImage.locked ? 'Unlock' : 'Lock'}
                </button>
                <button
                  onClick={() => duplicateImage(selectedImage.id)}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 bg-slate-700 rounded text-xs text-white hover:bg-slate-600"
                >
                  <Copy className="w-3 h-3" /> Duplicate
                </button>
                <button
                  onClick={() => bringToFront(selectedImage.id)}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 bg-slate-700 rounded text-xs text-white hover:bg-slate-600"
                >
                  <Layers className="w-3 h-3" /> Front
                </button>
                <button
                  onClick={() => sendToBack(selectedImage.id)}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 bg-slate-700 rounded text-xs text-white hover:bg-slate-600"
                >
                  <Layers className="w-3 h-3" /> Back
                </button>
              </div>

              <button
                onClick={() => deleteImage(selectedImage.id)}
                className="w-full mt-2 flex items-center justify-center gap-1 px-3 py-2 bg-red-600/20 text-red-400 rounded text-xs hover:bg-red-600/30"
              >
                <Trash2 className="w-3 h-3" /> Delete Image
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

// Range Slider Component
function Range({ label, value, min, max, step = 1, onChange, suffix = '' }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  suffix?: string;
}) {
  return (
    <div className="mb-3">
      <label className="flex justify-between text-xs text-slate-400 mb-1">
        <span>{label}</span>
        <span>{value}{suffix}</span>
      </label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-blue-500 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer"
      />
    </div>
  );
}

// Round rect path helper
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
