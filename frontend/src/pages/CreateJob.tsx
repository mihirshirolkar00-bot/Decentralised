// Create Job page — client deposits funds into escrow

import { useState } from "react";
import { useWallet } from "../hooks/useWallet";
import { createJob } from "../lib/contracts";
import { Toast } from "../components/Toast";

interface CreateJobProps {
  onNavigate: (page: string) => void;
}

export function CreateJob({ onNavigate }: CreateJobProps) {
  const { connected, publicKey, sign } = useWallet();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  // Simple hash of description string → u64
  const hashDescription = (s: string): bigint => {
    let h = 0n;
    for (let i = 0; i < s.length; i++) {
      h = (h * 31n + BigInt(s.charCodeAt(i))) & 0xFFFFFFFFFFFFFFFFn;
    }
    return h;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected || !publicKey) {
      setToast({ msg: "Please connect your wallet first.", type: "error" });
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setToast({ msg: "Enter a valid amount.", type: "error" });
      return;
    }

    setLoading(true);
    try {
      const hash = hashDescription(`${title}:${description}`);
      const txHash = await createJob(sign, publicKey, amountNum, hash);
      setToast({ msg: `Job created! Tx: ${txHash.slice(0, 12)}…`, type: "success" });
      setTimeout(() => onNavigate("jobs"), 2000);
    } catch (err: unknown) {
      setToast({
        msg: err instanceof Error ? err.message : "Transaction failed",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {toast && (
        <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />
      )}

      <div className="flex items-center gap-3">
        <button onClick={() => onNavigate("dashboard")} className="text-gray-400 hover:text-white">
          ← Back
        </button>
        <h2 className="text-xl font-bold text-white">Post a New Job</h2>
      </div>

      <div className="card">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Job title */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Job Title
            </label>
            <input
              className="input"
              placeholder="e.g. Build a Soroban smart contract"
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Description
            </label>
            <textarea
              className="input min-h-[120px] resize-y"
              placeholder="Describe the work, deliverables, and timeline…"
              value={description}
              onChange={e => setDescription(e.target.value)}
              required
            />
          </div>

          {/* Amount */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Escrow Amount (XLM)
            </label>
            <div className="relative">
              <input
                className="input pr-16"
                type="number"
                min="0.1"
                step="0.1"
                placeholder="100"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">
                XLM
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Funds will be locked in the escrow contract until work is approved.
            </p>
          </div>

          {/* Info box */}
          <div className="bg-brand-900/30 border border-brand-800 rounded-lg p-4 text-sm text-brand-300">
            <p className="font-medium mb-1">How escrow works:</p>
            <ol className="list-decimal list-inside space-y-1 text-brand-400 text-xs">
              <li>You deposit funds — locked on-chain.</li>
              <li>A freelancer accepts and completes the work.</li>
              <li>You approve → funds released. Reject → dispute opened.</li>
              <li>If you don't act within 7 days, funds auto-release.</li>
            </ol>
          </div>

          <button
            type="submit"
            disabled={loading || !connected}
            className="btn-primary w-full"
          >
            {loading ? "Creating job…" : "Create Job & Lock Funds"}
          </button>

          {!connected && (
            <p className="text-center text-sm text-yellow-400">
              Connect your Freighter wallet to continue.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
