"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type InputHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Trash2, X } from "lucide-react";
import type { Res } from "@/lib/action";

/* ───────── Toasts ───────── */

type Toast = { id: number; kind: "success" | "error"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-24 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 lg:bottom-4" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="card fade-in pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 shadow-xl">
            {t.kind === "success" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent" /> : <AlertCircle size={16} className="mt-0.5 shrink-0 text-danger" />}
            <span className="text-[13px]">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/** Runs a server action inside a transition with toast feedback. */
export function useRun() {
  const toast = useToast();
  const [pending, start] = useTransition();
  const run = useCallback(
    <T,>(fn: () => Promise<Res<T>>, success?: string, onDone?: (data?: T) => void) => {
      start(async () => {
        const res = await fn();
        if (res.ok) {
          if (success) toast("success", success);
          onDone?.(res.data);
        } else toast("error", res.error);
      });
    },
    [toast],
  );
  return { run, pending };
}

export function formToObject(form: HTMLFormElement) {
  const fd = new FormData(form);
  const obj: Record<string, string> = {};
  fd.forEach((v, k) => {
    if (typeof v === "string") obj[k] = v;
  });
  return obj;
}

/* ───────── Modal ───────── */

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`card sheet-up flex max-h-[92vh] w-full flex-col !rounded-b-none shadow-2xl sm:!rounded-b-[20px] ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}>
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-[17px] font-bold">{title}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

/* ───────── Buttons ───────── */

export function Submit({ pending, children, className = "" }: { pending: boolean; children: ReactNode; className?: string }) {
  return (
    <button type="submit" disabled={pending} className={`btn btn-primary ${className}`}>
      {pending && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}

export function DeleteButton({ action, label = "Delete", confirmText = "Delete this item? This can't be undone.", icon = true, className = "btn btn-ghost btn-sm btn-danger" }: { action: () => Promise<Res>; label?: string; confirmText?: string; icon?: boolean; className?: string }) {
  const { run, pending } = useRun();
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      aria-label={label}
      title={label}
      onClick={() => confirm(confirmText) && run(action, "Deleted")}
    >
      {pending ? <Loader2 size={13} className="animate-spin" /> : icon && <Trash2 size={13} />}
      {!icon || label !== "Delete" ? label : null}
    </button>
  );
}

/** Password input with a show/hide eye toggle. Drop-in replacement for `<input type="password">`. */
export function PasswordInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={`input pr-11 ${className}`} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        title={show ? "Hide" : "Show"}
        className="btn btn-ghost btn-icon !size-8 absolute right-1.5 top-1/2 -translate-y-1/2 text-muted"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-[11.5px] text-muted">{hint}</p>}
    </div>
  );
}

export function SegmentedLinks({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="inline-flex rounded-[9px] border border-line bg-bg p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} className={`rounded-[7px] px-2.5 py-1 text-[12px] font-medium transition ${value === o.value ? "bg-surface2 text-fg shadow-sm" : "text-muted hover:text-fg"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
