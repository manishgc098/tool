import { useCallback, useState } from 'react';
import { createWorker } from 'tesseract.js';

export function useOCR() {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const recognize = useCallback(async (imageUrl: string): Promise<string> => {
    setIsProcessing(true);
    setProgress(0);
    const worker = await createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') setProgress(Math.round(m.progress * 100));
      },
    });
    const ret = await worker.recognize(imageUrl);
    await worker.terminate();
    setIsProcessing(false);
    setProgress(100);
    return ret.data.text;
  }, []);

  return { recognize, isProcessing, progress };
}
