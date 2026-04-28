// Jobs listing page — freelancers browse and accept jobs

import { useState, useEffect, useCallback } from "react";
import { useWallet } from "../hooks/useWallet";
import {
  acceptJob,
  submitWork,
  approveWork,
  rejectWork,
  finaliseDispute,
  timeoutRelease,
  getAllJobs,
  type Job,
  type JobStatus,
} from "../lib/contracts";
import { StatusBadge } from "../components/StatusBadge";
import { StarRating } from "../components/StarRating";
import { Toast } from "../components/Toast";

type FilterTab = "All" | JobStatus;

const FILTER_TABS: FilterTab[] = ["All", "Pending", "Active", "Submitted", "Disputed", "Resolved"];

interface JobsProps {
  onNavigate: (page: string) => void;
}

export function Jobs({ onNavigate }: JobsProps) {
  const { connected, publicKey, sign } = useWallet();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [fetching, setFetching] = useState(false);
  const [filter, setFilter] = useState<FilterTab>("All");
  const [loading, setLoading] = useState<bigint | null>(null);
  const [rating, setRating] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const fetchJobs = useCallback(async () => {
    setFetching(true);
    try {
      const onChainJobs = await getAllJobs();
      setJobs(onChainJobs);
    } catch {
      // Contract not deployed yet — show empty state
      setJobs([]);
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleAction = async (action: () => Promise<string>, jobId: bigint) => {
    setLoading(jobId);
    try {
      const tx = await action();
      setToast({ msg: `Success! Tx: ${tx.slice(0, 12)}…`, type: "success" });
      // Refresh jobs after action
      await fetchJobs();
    } catch (err: unknown) {
      setToast({
        msg: err instanceof Error ? err.message : "Transaction failed",
        type: "error",
      });
    } finally {
      setLoading(null);
    }
  };

  const isClient = (job: Job) => publicKey === job.client;
  const isFreelancer = (job: Job) => publicKey === job.freelancer;

  const filteredJobs = filter === "All"
    ? jobs
    : jobs.filter(j => j.status === filter);

  const amountXlm = (stroops: bigint) =>
    (Number(stroops) / 10_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      {toast && (
        <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white">Jobs</h2>
        <div className="flex gap-2">
          <button
            onClick={fetchJobs}
            disabled={fetching}
            className="btn-secondary text-sm"
            title="Refresh jobs"
          >
            {fetching ? "⟳" : "↻"} Refresh
          </button>
          <button onClick={() => onNavigate("create-job")} className="btn-primary text-sm">
            + Post Job
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {FILTER_TABS.map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`text-xs py-1 px-3 rounded-full border transition-colors ${
              filter === f
                ? "bg-brand-600 border-brand-500 text-white"
                : "bg-gray-800 border-gray-700 text-gray-400 hover:text-white"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Loading state */}
      {fetching && (
        <div className="card text-center text-gray-500 py-8">
          <div className="text-2xl mb-2 animate-spin inline-block">⟳</div>
          <p className="text-sm">Loading jobs from chain…</p>
        </div>
      )}

      {/* Empty state */}
      {!fetching && filteredJobs.length === 0 && (
        <div className="card text-center text-gray-500 py-12">
          <div className="text-4xl mb-3">💼</div>
          <p>
            {filter === "All"
              ? "No jobs found. Be the first to post one!"
              : `No ${filter.toLowerCase()} jobs right now.`}
          </p>
          {filter === "All" && (
            <button
              onClick={() => onNavigate("create-job")}
              className="btn-primary text-sm mt-4"
            >
              Post a Job
            </button>
          )}
        </div>
      )}

      {/* Job cards */}
      {!fetching && (
        <div className="space-y-4">
          {filteredJobs.map(job => (
            <div key={String(job.id)} className="card hover:border-gray-700 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-white font-mono text-sm">
                      Job #{String(job.id)}
                    </h3>
                    <StatusBadge status={job.status} />
                  </div>
                  <p className="text-xs text-gray-500 mt-1 font-mono break-all">
                    Hash: {String(job.descriptionHash)}
                  </p>
                  <div className="flex flex-wrap gap-4 mt-3 text-xs text-gray-500">
                    <span>💰 {amountXlm(job.amount)} XLM</span>
                    <span>👤 {job.client.slice(0, 8)}…</span>
                    {job.freelancer && (
                      <span>🛠 {job.freelancer.slice(0, 8)}…</span>
                    )}
                    {job.rating > 0 && (
                      <span>⭐ {job.rating}/5</span>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                {connected && (
                  <div className="flex flex-col gap-2 shrink-0">
                    {/* Freelancer: accept pending job */}
                    {job.status === "Pending" && !isClient(job) && (
                      <button
                        className="btn-primary text-sm"
                        disabled={loading === job.id}
                        onClick={() =>
                          handleAction(() => acceptJob(sign, publicKey!, job.id), job.id)
                        }
                      >
                        {loading === job.id ? "…" : "Accept Job"}
                      </button>
                    )}

                    {/* Freelancer: submit work */}
                    {job.status === "Active" && isFreelancer(job) && (
                      <button
                        className="btn-primary text-sm"
                        disabled={loading === job.id}
                        onClick={() =>
                          handleAction(() => submitWork(sign, publicKey!, job.id), job.id)
                        }
                      >
                        {loading === job.id ? "…" : "Submit Work"}
                      </button>
                    )}

                    {/* Client: approve or reject submitted work */}
                    {job.status === "Submitted" && isClient(job) && (
                      <div className="space-y-2">
                        <StarRating
                          value={rating[String(job.id)] ?? 5}
                          onChange={v => setRating(r => ({ ...r, [String(job.id)]: v }))}
                        />
                        <button
                          className="btn-primary text-sm w-full"
                          disabled={loading === job.id}
                          onClick={() =>
                            handleAction(
                              () => approveWork(sign, publicKey!, job.id, rating[String(job.id)] ?? 5),
                              job.id
                            )
                          }
                        >
                          ✅ Approve
                        </button>
                        <button
                          className="btn-danger text-sm w-full"
                          disabled={loading === job.id}
                          onClick={() =>
                            handleAction(() => rejectWork(sign, publicKey!, job.id), job.id)
                          }
                        >
                          ❌ Raise Dispute
                        </button>
                      </div>
                    )}

                    {/* Anyone: finalise a resolved dispute */}
                    {job.status === "Disputed" && (
                      <button
                        className="btn-secondary text-sm"
                        disabled={loading === job.id}
                        onClick={() =>
                          handleAction(() => finaliseDispute(sign, publicKey!, job.id), job.id)
                        }
                      >
                        {loading === job.id ? "…" : "Finalise Dispute"}
                      </button>
                    )}

                    {/* Anyone: trigger timeout release */}
                    {job.status === "Submitted" && !isClient(job) && (
                      <button
                        className="btn-secondary text-sm"
                        disabled={loading === job.id}
                        onClick={() =>
                          handleAction(() => timeoutRelease(sign, publicKey!, job.id), job.id)
                        }
                        title="Auto-release funds after 7-day timeout"
                      >
                        {loading === job.id ? "…" : "⏱ Timeout Release"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
