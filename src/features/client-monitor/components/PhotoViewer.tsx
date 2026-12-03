import { useEffect, useState } from "react";

interface Props {
  title: string;
  /** Loads the image with the staff sign-in; null when there is none. */
  load: () => Promise<Blob | null>;
  onClose: () => void;
}

/** A driver's photo or a refill's receipt, in a dialog. */
export function PhotoViewer({ title, load, onClose }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "none" | "failed" | "ok">("loading");

  useEffect(() => {
    let live = true;
    let made: string | null = null;
    load()
      .then((blob) => {
        if (!live) return;
        if (!blob) { setState("none"); return; }
        made = URL.createObjectURL(blob);
        setUrl(made);
        setState("ok");
      })
      .catch(() => { if (live) setState("failed"); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[300] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl max-w-[90vw] max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-[#E9EDEF]">
          <div className="font-black text-[13px] text-[#111B21]">{title}</div>
          <button onClick={onClose} className="h-7 px-2.5 rounded-lg border border-[#E9EDEF] bg-white text-[12px] font-extrabold cursor-pointer">
            Close
          </button>
        </div>
        <div className="p-3 flex items-center justify-center min-w-[280px] min-h-[200px] overflow-auto">
          {state === "loading" && <div className="text-[12px] text-[#667781]">Loading...</div>}
          {state === "none" && <div className="text-[12px] text-[#667781]">There is no image.</div>}
          {state === "failed" && <div className="text-[12px] text-[#DC2626]">Couldn't load the image.</div>}
          {state === "ok" && url && <img src={url} alt={title} className="max-w-[85vw] max-h-[75vh] object-contain" />}
        </div>
      </div>
    </div>
  );
}
