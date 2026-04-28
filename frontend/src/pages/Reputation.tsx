// Reputation page — view on-chain reputation for any address

import { useState } from "react";
import { useWallet } from "../hooks/useWallet";
import { getReputation } from "../lib/contracts";
import { StarRating } from "../components/StarRating";

interface RepData {
  totalJobs: number;
  successfulJobs: number;
  averageRating: number;
}

interface ReputationProps {
  onNavigate: (page: string) => void;
}

export function Reputation({ onNavigate }: ReputationProps) {
  const { publicKey } = useWallet();
  const [address, setAddress] = useState(publicKey ?? "");
  const [data, setData] = useState<RepData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookup = async () => {
    if (!address.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const rep = await getReputation(address.trim());
      setData(rep);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setLoading(false);
    }
  };

  // averageRating is stored ×100 (e.g. 450 = 4.5 stars)
  const starValue = data ? Math.round(data.averageRating / 100) : 0;
  const successRate = data && data.totalJobs > 0
    ? Math.round((data.successfulJobs / data.totalJobs) * 100)
    : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => onNavigate("dashboard")} className="text-gray-400 hover:text-white">
          ← Back
        </button>
        <h2 className="text-xl font-bold text-white">On-Chain Reputation</h2>
      </div>

      {/* Lookup form */}
      <div className="card">
        <label className="block text-sm font-medium text-gray-300 mb-2">
          Stellar Address
        </label>
        <div className="flex gap-2">
          <input
            className="input flex-1"
            placeholder="G…"
            value={address}
            onChange={e => setAddress(e.target.value)}
            onKeyDown={e => e.key === "Enter" && lookup()}
          />
          <button
            onClick={lookup}
            disabled={loading}
            className="btn-primary shrink-0"
          >
            {loading ? "…" : "Look up"}
          </button>
        </div>
        {publicKey && address !== publicKey && (
          <button
            className="text-xs text-brand-400 mt-2 hover:underline"
            onClick={() => setAddress(publicKey)}
          >
            Use my address
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="card border-red-800 text-red-400 text-sm">{error}</div>
      )}

      {/* Results */}
      {data && (
        <div className="card space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-brand-600 flex items-center justify-center text-xl font-bold">
              {address.slice(0, 2)}
            </div>
            <div>
              <p className="font-mono text-sm text-gray-300">
                {address.slice(0, 12)}…{address.slice(-6)}
              </p>
              <StarRating value={starValue} readonly />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="bg-gray-800 rounded-lg p-3">
              <div className="text-2xl font-bold text-white">{data.totalJobs}</div>
              <div className="text-xs text-gray-500 mt-1">Total Jobs</div>
            </div>
            <div className="bg-gray-800 rounded-lg p-3">
              <div className="text-2xl font-bold text-green-400">{data.successfulJobs}</div>
              <div className="text-xs text-gray-500 mt-1">Successful</div>
            </div>
            <div className="bg-gray-800 rounded-lg p-3">
              <div className="text-2xl font-bold text-yellow-400">{successRate}%</div>
              <div className="text-xs text-gray-500 mt-1">Success Rate</div>
            </div>
          </div>

          <div className="bg-gray-800 rounded-lg p-4">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm text-gray-400">Average Rating</span>
              <span className="text-sm font-bold text-white">
                {(data.averageRating / 100).toFixed(1)} / 5.0
              </span>
            </div>
            <div className="w-full bg-gray-700 rounded-full h-2">
              <div
                className="bg-yellow-400 h-2 rounded-full transition-all"
                style={{ width: `${(data.averageRating / 500) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!data && !loading && !error && (
        <div className="card text-center text-gray-500 py-12">
          <div className="text-4xl mb-3">⭐</div>
          <p>Enter an address to view their on-chain reputation.</p>
        </div>
      )}
    </div>
  );
}
