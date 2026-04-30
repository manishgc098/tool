import Navbar from '@/components/Layout/Navbar';
import CollageBuilder from '@/components/Collage/CollageBuilder';

export default function CollagePage() {
  return (
    <div className="flex flex-col h-screen bg-slate-850 overflow-hidden">
      <Navbar />
      <CollageBuilder />
    </div>
  );
}
