// Root application component — handles client-side routing

import { useState } from "react";
import { Navbar } from "./components/Navbar";
import { Dashboard } from "./pages/Dashboard";
import { CreateJob } from "./pages/CreateJob";
import { Jobs } from "./pages/Jobs";
import { Reputation } from "./pages/Reputation";
import { Disputes } from "./pages/Disputes";

type Page = "dashboard" | "create-job" | "jobs" | "reputation" | "disputes";

export default function App() {
  const [page, setPage] = useState<Page>("dashboard");

  const navigate = (p: string) => setPage(p as Page);

  const renderPage = () => {
    switch (page) {
      case "create-job":  return <CreateJob onNavigate={navigate} />;
      case "jobs":        return <Jobs onNavigate={navigate} />;
      case "reputation":  return <Reputation onNavigate={navigate} />;
      case "disputes":    return <Disputes onNavigate={navigate} />;
      default:            return <Dashboard onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-950">
      <Navbar onNavigate={navigate} currentPage={page} />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {renderPage()}
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-800 flex md:hidden z-40">
        {[
          { icon: "🏠", label: "Home",       page: "dashboard"  },
          { icon: "💼", label: "Jobs",        page: "jobs"       },
          { icon: "⭐", label: "Reputation",  page: "reputation" },
          { icon: "⚖️", label: "Disputes",   page: "disputes"   },
        ].map(item => (
          <button
            key={item.page}
            onClick={() => navigate(item.page)}
            className={`flex-1 flex flex-col items-center py-2 text-xs transition-colors ${
              page === item.page ? "text-brand-400" : "text-gray-500"
            }`}
          >
            <span className="text-lg">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Bottom padding for mobile nav */}
      <div className="h-16 md:hidden" />
    </div>
  );
}
