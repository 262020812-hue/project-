import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => undefined,
});

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `tst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0 no-print"
      >
        {toasts.map((item) => {
          const Icon =
            item.tone === 'error'
              ? AlertCircle
              : item.tone === 'success'
                ? CheckCircle2
                : Info;
          const borderTone =
            item.tone === 'error'
              ? 'border-[#B91C1C]/35 text-[#991B1B]'
              : item.tone === 'success'
                ? 'border-[#15803D]/35 text-[#166534]'
                : 'border-[#0B192C]/15 text-[#0B192C]';
          const iconColor =
            item.tone === 'error'
              ? 'text-[#B91C1C]'
              : item.tone === 'success'
                ? 'text-[#15803D]'
                : 'text-[#D95D16]';

          return (
            <div
              key={item.id}
              className={`pointer-events-auto bg-white border ${borderTone} rounded-xl shadow-lg px-4 py-3 flex items-start gap-3 text-xs`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[#0B192C]">{item.title}</p>
                {item.description && (
                  <p className="text-[#0B192C]/65 mt-0.5 leading-relaxed">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="text-[#0B192C]/45 hover:text-[#0B192C] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
