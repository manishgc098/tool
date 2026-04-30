import Navbar from '@/components/Layout/Navbar';
import PdfTools from '@/components/Tools/PdfTools';

export default function PdfToolsPage() {
  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Navbar />
      <PdfTools />
    </div>
  );
}
