import Navbar from '@/components/Layout/Navbar';
import Dropzone from '@/components/Home/Dropzone';

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-slate-850">
      <Navbar />
      <Dropzone />
    </div>
  );
}
