// Main dashboard — shows stats and quick-action cards

import { useState, useEffect } from "react";
import { useWallet } from "../hooks/useWallet";
import { getAllJobs, getReputation } from "../lib/contracts";

interface DashboardProps {
  onNavigate: (page: string) => void;
}

interface Stats {
  activeJobs: number;
  escrowLocked: string;
  reputation: string;
  disputes: number;
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const { connected, publicKey } = useWallet();
  const [stats, setStats] = useState<Stats>({
    activeJobs: 0,
    escrowLocked: "—",
    reputation: "—",
    disputes: 0,
  });
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    if (!connected || !publicKey) return;

    (async () => {
      setLoadingStats(true);
      try {
        const [jobs, rep] = await Promise.all([
          getAllJobs(),
          getReputation(publicKey),
        ]);

        const myActiveJobs = jobs.filter(
          j => (j.client === publicKey || j.freelancer === publicKey) &&
               (j.status === "Active" || j.status === "Submitted")
        ).length;

        const myEscrow = jobs
          .filter(j => j.client === publicKey && (j.status === "Pending" || j.status === "Active" || j.status === "Submitted"))
          .reduce((sum, j) => sum + Number(j.amount), 0);

        const myDisputes = jobs.filter(
          j => (j.client === publicKey || j.freelancer === publicKey) && j.status === "Disputed"
        ).length;

        const avgRating = rep.totalJobs > 0
          ? (rep.averageRating / 100).toFixed(1)
          : "—";

        setStats({
          activeJobs: myActiveJobs,
          escrowLocked: myEscrow > 0
            ? `${(myEscrow / 10_000_000).toFixed(1)} XLM`
            : "0 XLM",
          reputation: rep.totalJobs > 0 ? `${avgRating} ★` : "—",
          disputes: myDisputes,
        });
      } catch {
        // Contract not deployed yet — keep defaults
      } finally {
        setLoadingStats(false);
      }
    })();
  }, [connected, publicKey]);

  const statCards = [
    { label: "Active Jobs",   value: connected ? String(stats.activeJobs)  : "—", icon: "💼" },
    { label: "Escrow Locked", value: connected ? stats.escrowLocked         : "—", icon: "🔒" },
    { label: "Reputation",    value: connected ? stats.reputation           : "—", icon: "⭐" },
    { label: "Disputes",      value: connected ? String(stats.disputes)     : "—", icon: "⚖️" },
  ];

  const actions = [
    {
      title: "Post a Job",
      description: "Create a new job and deposit funds into escrow.",
      icon: "📝",
      page: "create-job",
      colour: "from-brand-600 to-brand-700",
    },
    {
      title: "Browse Jobs",
      description: "Find open jobs and accept work as a freelancer.",
      icon: "🔍",
      page: "jobs",
      colour: "from-purple-600 to-purple-700",
    },
    {
      title: "My Reputation",
      description: "View your on-chain reputation and ratings.",
      icon: "⭐",
      page: "reputation",
      colour: "from-yellow-600 to-yellow-700",
    },
    {
      title: "Disputes",
      description: "Vote on open disputes and claim staking rewards.",
      icon: "⚖️",
      page: "disputes",
      colour: "from-red-600 to-red-700",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="card bg-gradient-to-br from-brand-900/40 to-gray-900 border-brand-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Decentralised Freelancer Escrow
            </h1>
            <p className="text-gray-400 mt-1 text-sm sm:text-base">
              Trustless payments · On-chain reputation · Community dispute resolution
            </p>
          </div>
          {!connected && (
            <div className="shrink-0">
              <p className="text-yellow-400 text-sm bg-yellow-400/10 border border-yellow-400/20 rounded-lg px-4 py-2">
                ⚠️ Connect your Freighter wallet to get started
              </p>
            </div>
          )}
        </div>

        {connected && publicKey && (
          <div className="mt-4 text-xs text-gray-500 font-mono">
            Connected: {publicKey}
          </div>
        )}
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(s => (
          <div key={s.label} className="card text-center">
            <div className="text-3xl mb-2">{s.icon}</div>
            <div className={`text-2xl font-bold text-white ${loadingStats ? "animate-pulse" : ""}`}>
              {s.value}
            </div>
            <div className="text-xs text-gray-500 mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Action cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {actions.map(a => (
          <button
            key={a.page}
            onClick={() => onNavigate(a.page)}
            className="card text-left hover:border-gray-600 transition-all hover:scale-[1.01] group"
          >
            <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${a.colour} flex items-center justify-center text-xl mb-3`}>
              {a.icon}
            </div>
            <h3 className="font-semibold text-white group-hover:text-brand-400 transition-colors">
              {a.title}
            </h3>
            <p className="text-sm text-gray-400 mt-1">{a.description}</p>
          </button>
        ))}
      </div>

      {/* Network info */}
      <div className="card border-gray-800">
        <h3 className="text-sm font-semibold text-gray-400 mb-3">Network</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
          <div>
            <span className="text-gray-500">Network: </span>
            <span className="text-green-400">Stellar Testnet</span>
          </div>
          <div>
            <span className="text-gray-500">Token: </span>
            <span className="text-brand-400">FLT (Freelancer Token)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
