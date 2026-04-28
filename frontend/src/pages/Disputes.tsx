// Disputes page — view open disputes and cast votes

import { useState, useEffect, useCallback } from "react";
import { useWallet } from "../hooks/useWallet";
import {
  voteOnDispute,
  resolveDispute,
  claimStake,
  getDispute,
  getAllJobs,
  type Dispute,
} from "../lib/contracts";
import { Toast } from "../components/Toast";

interface DisputesProps {
  onNavigate: (page: string) => void;
}

export function Disputes({ onNavigate }: DisputesProps) {
  const { connected, publicKey, sign } = useWallet();
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [fetching, setFetching] = useState(false);
  const [stake, setStake] = useState("1000000");
  const [loading, setLoading] = useState<bigint | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const fetchDisputes = useCallback(async () => {
    setFetching(true);
    try {
      // Get all disputed jobs, then fetch their dispute records
      const jobs = await getAllJobs();
      const disputedJobs = jobs.filter(j => j.status === "Disputed" || j.status === "Resolved");
      const results = await Promise.allSettled(
        disputedJobs.map(j => getDispute(j.id))
      );
      const loaded = results
        .filter((r): r is PromiseFulfilledResult<Dispute> =>
          r.status === "fulfilled" && r.value !== null
        )
        .map(r => r.value);
      setDisputes(loaded);
    } catch {
      setDisputes([]);
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    fetchDisputes();
  }, [fetchDisputes]);

  const handleAction = async (action: () => Promise<string>, jobId: bigint) => {
    if (!connected || !publicKey) {
      setToast({ msg: "Connect wallet first.", type: "error" });
      return;
    }
    setLoading(jobId);
    try {
      const tx = await action();
      setToast({ msg: `Success! Tx: ${tx.slice(0, 12)}…`, type: "success" });
      await fetchDisputes();
    } catch (err: unknown) {
      setToast({
        msg: err instanceof Error ? err.message : "Transaction failed",
        type: "error",
      });
    } finally {
      setLoading(null);
    }
  };

  const amountXlm = (stroops: bigint) =>
    (Number(stroops) / 10_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

  const openDisputes = disputes.filter(d => d.status === "Open");
  const resolvedDisputes = disputes.filter(d => d.status !== "Open");

  return (
    <div className="space-y-6">
      {toast && (
        <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />
      )}

      <div className="flex items-center gap-3">
        <button onClick={() => onNavigate("dashboard")} className="text-gray-400 hover:text-white">
          ← Back
        </button>
        <h2 className="text-xl font-bold text-white">Disputes</h2>
        <button
          onClick={fetchDisputes}
          disabled={fetching}
          className="btn-secondary text-sm ml-auto"
        >
          {fetching ? "⟳" : "↻"} Refresh
        </button>
      </div>

      {/* How it works */}
      <div className="card border-yellow-800 bg-yellow-900/10">
        <h3 className="text-sm font-semibold text-yellow-400 mb-2">⚖️ How Dispute Voting Works</h3>
        <ul className="text-xs text-yellow-300/80 space-y-1 list-disc list-inside">
          <li>Stake FLT tokens to vote on the outcome.</li>
          <li>Majority (by stake weight) decides: freelancer or client wins.</li>
          <li>Winning voters reclaim their stake; losing voters forfeit it.</li>
          <li>Voting window: ~1 hour (720 ledgers).</li>
        </ul>
      </div>

      {/* Stake input */}
      <div className="card">
        <label className="block text-sm font-medium text-gray-300 mb-2">
          Stake Amount (FLT base units)
        </label>
        <input
          className="input"
          type="number"
          min="1000000"
          value={stake}
          onChange={e => setStake(e.target.value)}
        />
        <p className="text-xs text-gray-500 mt-1">Minimum: 1,000,000 (1 FLT)</p>
      </div>

      {/* Loading */}
      {fetching && (
        <div className="card text-center text-gray-500 py-8">
          <div className="text-2xl mb-2 animate-spin inline-block">⟳</div>
          <p className="text-sm">Loading disputes from chain…</p>
        </div>
      )}

      {/* Open disputes */}
      {!fetching && (
        <>
          <h3 className="text-sm font-semibold text-gray-400">
            Active Disputes ({openDisputes.length})
          </h3>

          {openDisputes.length === 0 ? (
            <div className="card text-center text-gray-500 py-12">
              <div className="text-4xl mb-3">⚖️</div>
              <p>No active disputes right now.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {openDisputes.map(d => {
                const total = Number(d.votesFreelancer + d.votesClient);
                const freelancerPct = total > 0
                  ? Math.round((Number(d.votesFreelancer) / total) * 100)
                  : 50;
                const clientPct = 100 - freelancerPct;

                return (
                  <div key={String(d.jobId)} className="card space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-white">
                          Job #{String(d.jobId)}
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {amountXlm(d.escrowAmount)} XLM at stake
                        </p>
                      </div>
                      <div className="text-xs text-red-400 bg-red-900/20 border border-red-800 rounded px-2 py-1">
                        🔴 Open
                      </div>
                    </div>

                    {/* Parties */}
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-gray-800 rounded-lg p-3">
                        <div className="text-gray-400 mb-1">Client</div>
                        <div className="font-mono text-gray-300">{d.client.slice(0, 10)}…</div>
                      </div>
                      <div className="bg-gray-800 rounded-lg p-3">
                        <div className="text-gray-400 mb-1">Freelancer</div>
                        <div className="font-mono text-gray-300">{d.freelancer.slice(0, 10)}…</div>
                      </div>
                    </div>

                    {/* Vote bar */}
                    <div>
                      <div className="flex justify-between text-xs text-gray-400 mb-1">
                        <span>🛠 Freelancer {freelancerPct}%</span>
                        <span>👤 Client {clientPct}%</span>
                      </div>
                      <div className="flex h-3 rounded-full overflow-hidden bg-gray-700">
                        <div
                          className="bg-brand-500 transition-all"
                          style={{ width: `${freelancerPct}%` }}
                        />
                        <div
                          className="bg-red-500 transition-all"
                          style={{ width: `${clientPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-gray-600 mt-1">
                        <span>{(Number(d.votesFreelancer) / 1_000_000).toFixed(1)} FLT</span>
                        <span>{(Number(d.votesClient) / 1_000_000).toFixed(1)} FLT</span>
                      </div>
                    </div>

                    {/* Vote buttons */}
                    {connected && (
                      <div className="flex flex-col sm:flex-row gap-3">
                        <button
                          className="btn-primary flex-1 text-sm"
                          disabled={loading === d.jobId}
                          onClick={() =>
                            handleAction(
                              () => voteOnDispute(sign, publicKey!, d.jobId, true, BigInt(stake)),
                              d.jobId
                            )
                          }
                        >
                          {loading === d.jobId ? "…" : "Vote: Freelancer Wins"}
                        </button>
                        <button
                          className="btn-danger flex-1 text-sm"
                          disabled={loading === d.jobId}
                          onClick={() =>
                            handleAction(
                              () => voteOnDispute(sign, publicKey!, d.jobId, false, BigInt(stake)),
                              d.jobId
                            )
                          }
                        >
                          {loading === d.jobId ? "…" : "Vote: Refund Client"}
                        </button>
                        <button
                          className="btn-secondary text-sm"
                          disabled={loading === d.jobId}
                          onClick={() =>
                            handleAction(
                              () => resolveDispute(sign, publicKey!, d.jobId),
                              d.jobId
                            )
                          }
                          title="Resolve after voting window closes"
                        >
                          {loading === d.jobId ? "…" : "Resolve"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Resolved disputes */}
          {resolvedDisputes.length > 0 && (
            <>
              <h3 className="text-sm font-semibold text-gray-400 mt-4">
                Resolved Disputes ({resolvedDisputes.length})
              </h3>
              <div className="space-y-3">
                {resolvedDisputes.map(d => (
                  <div key={String(d.jobId)} className="card opacity-75 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white text-sm">
                        Job #{String(d.jobId)}
                      </span>
                      <span className={`text-xs px-2 py-1 rounded border ${
                        d.status === "ResolvedForFreelancer"
                          ? "text-green-400 bg-green-900/20 border-green-800"
                          : "text-red-400 bg-red-900/20 border-red-800"
                      }`}>
                        {d.status === "ResolvedForFreelancer" ? "🛠 Freelancer Won" : "👤 Client Won"}
                      </span>
                    </div>
                    {connected && (
                      <button
                        className="btn-secondary text-xs w-full"
                        disabled={loading === d.jobId}
                        onClick={() =>
                          handleAction(
                            () => claimStake(sign, publicKey!, d.jobId),
                            d.jobId
                          )
                        }
                      >
                        {loading === d.jobId ? "…" : "Claim Stake"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
