// Top navigation bar with wallet connect button

import { useWallet } from "../hooks/useWallet";

interface NavbarProps {
  onNavigate: (page: string) => void;
  currentPage: string;
}

export function Navbar({ onNavigate, currentPage }: NavbarProps) {
  const { connected, publicKey, connecting, connect, disconnect } = useWallet();

  const shortKey = publicKey
    ? `${publicKey.slice(0, 6)}…${publicKey.slice(-4)}`
    : null;

  const navLinks = [
    { label: "Jobs",       page: "jobs"       },
    { label: "Reputation", page: "reputation" },
    { label: "Disputes",   page: "disputes"   },
  ];

  return (
    <nav className="border-b border-gray-800 bg-gray-950/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo */}
        <button
          onClick={() => onNavigate("dashboard")}
          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
        >
          <span className="text-2xl">🔐</span>
          <span className="font-bold text-lg text-white hidden sm:block">
            FreelanceChain
          </span>
        </button>

        {/* Nav links — hidden on mobile */}
        <div className="hidden md:flex items-center gap-6 text-sm">
          {navLinks.map(link => (
            <button
              key={link.page}
              onClick={() => onNavigate(link.page)}
              className={`transition-colors ${
                currentPage === link.page
                  ? "text-white font-medium"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {link.label}
            </button>
          ))}
        </div>

        {/* Wallet button */}
        <div>
          {connected ? (
            <div className="flex items-center gap-3">
              <span className="hidden sm:block text-xs text-gray-400 font-mono bg-gray-800 px-3 py-1.5 rounded-lg">
                {shortKey}
              </span>
              <button onClick={disconnect} className="btn-secondary text-sm">
                Disconnect
              </button>
            </div>
          ) : (
            <button
              onClick={connect}
              disabled={connecting}
              className="btn-primary text-sm"
            >
              {connecting ? "Connecting…" : "Connect Freighter"}
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
