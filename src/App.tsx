import {useState} from 'react';
import {AlertCircle, CheckCircle2} from 'lucide-react';
import {AdminAuthView} from './components/AdminAuthView.tsx';
import {AdminLayout} from './components/AdminLayout.tsx';
import {PublicSite} from './components/PublicSite.tsx';
import {CmsProvider, useCms} from './context/CmsContext.tsx';

function CmsRouter() {
  const {user, authChecked, toast} = useCms();
  const [surface, setSurface] = useState<'site' | 'admin'>('site');

  return (
    <>
      {surface === 'site' ? (
        <PublicSite onOpenAdmin={() => setSurface('admin')} />
      ) : !authChecked ? (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs text-slate-500">
          ...
        </div>
      ) : !user ? (
        <AdminAuthView onBackToSite={() => setSurface('site')} />
      ) : (
        <AdminLayout onViewSite={() => setSurface('site')} />
      )}

      {/* Global Feedback Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 end-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium shadow-sm ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <CmsProvider>
      <CmsRouter />
    </CmsProvider>
  );
}
