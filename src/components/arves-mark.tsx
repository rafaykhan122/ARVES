export default function ArvesMark({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-[0_10px_26px_-10px_rgba(37,99,235,0.9)] ${className}`}><svg className="h-6 w-6" fill="none" viewBox="0 0 24 24"><path d="M12 3 4.5 20h3.2l1.5-3.6h5.6l1.5 3.6h3.2L12 3Z" fill="currentColor" /><path d="m10.3 13.6 1.7-4.2 1.7 4.2h-3.4Z" fill="#2563eb" /></svg></span>;
}
