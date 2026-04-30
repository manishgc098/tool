export interface Page {
  id: string;
  imageUrl: string;
  name: string;
  croppedUrl?: string;
  processedUrl?: string;
  ocrText?: string;
  annotations?: Annotation[];
  corners?: [number, number][];
}

export interface Annotation {
  id: string;
  type: 'highlight' | 'draw' | 'text' | 'signature';
  color: string;
  points?: { x: number; y: number }[];
  text?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface FilterSettings {
  brightness: number;
  contrast: number;
  grayscale: boolean;
  magicColor: boolean;
  invert: boolean;
  blackWhite: boolean;
  original: boolean;
  lighten: boolean;
}
