// Simple toast notification component

import { useEffect } from "react";

interface ToastProps {
  message: string;
  type: "success" | "error" | "info";
  onClose: () => void;
}

export function Toast({ message, type, onClose }: ToastProps) {
  // Auto-dismiss after 5 seconds
  useEffect(() => {
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [onClose]);

  const colours = {
    success: "bg-green-800 border-green-600 text-green-100",
    error:   "bg-red-900 border-red-700 text-red-100",
    info:    "bg-blue-900 border-blue-700 text-blue-100",
  };

  const icons = { success: "✅", error: "❌", info: "ℹ️" };

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 flex items-start gap-3 border rounded-xl px-4 py-3 shadow-xl max-w-sm ${colours[type]}`}
      role="alert"
    >
      <span className="text-lg">{icons[type]}</span>
      <p className="text-sm flex-1">{message}</p>
      <button onClick={onClose} className="text-current opacity-60 hover:opacity-100 ml-2">
        ✕
      </button>
    </div>
  );
}
