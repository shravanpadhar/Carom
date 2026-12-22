import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface ToastItem { id: number; text: string; tone: 'info' | 'error' }
const Ctx = createContext<(text: string, tone?: 'info' | 'error') => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const push = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    const id = next.current++;
    setItems((xs) => [...xs.filter((x) => x.text !== text), { id, text, tone }]);
    window.setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div key={t.id} role="status" className={`pointer-events-auto max-w-md rounded-ctl border bg-surface-2 px-4 py-3 text-sm shadow-lg ${t.tone === 'error' ? 'border-danger/50' : 'border-line'}`}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
