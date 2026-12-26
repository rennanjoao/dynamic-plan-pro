import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Painel que sobe no celular e entra pela direita em telas largas. */
export function Sheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !ref.current) return;
      const items = ref.current.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea");
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); previous?.focus?.({ preventScroll: true }); };
    // onClose é recriado a cada render; o efeito deve rodar só ao abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ep-overlay" onClick={onClose}>
      <div className="ep-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="ep-sheet-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="ep-icon" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="ep-sheet-body">{children}</div>
      </div>
    </div>
  );
}

export interface ToastData { id: number; text: string; undo?: () => void }

export function Toast({ toast, onDone }: { toast: ToastData | null; onDone: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(onDone, toast.undo ? 5000 : 3000);
    return () => window.clearTimeout(t);
  }, [toast, onDone]);
  return (
    <div className="ep-toast-zone" role="status" aria-live="polite">
      {toast && (
        <div className="ep-toast" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo?.(); onDone(); }}>Desfazer</button>}
        </div>
      )}
    </div>
  );
}
