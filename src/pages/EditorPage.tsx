import Navbar from '@/components/Layout/Navbar';
import DocumentWorkspace from '@/components/DocumentView/DocumentWorkspace';

export default function EditorPage() {
  return (
    <div className="flex flex-col h-screen bg-white dark:bg-slate-850 overflow-hidden">
      <Navbar />
      <DocumentWorkspace />
    </div>
  );
}
