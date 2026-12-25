import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ConsoleHeader from './components/ConsoleHeader.jsx';
import LandingPage from './components/LandingPage.jsx';
import LiveTriageTab from './components/LiveTriageTab.jsx';
import RiskOverviewTab from './components/RiskOverviewTab.jsx';
import CopilotTab from './components/CopilotTab.jsx';
import { fetchTickets } from './lib/api.js';
import { DEMO_TICKETS, INITIAL_FORM_STATE } from './lib/constants.js';

function getViewFromHash() {
  if (typeof window === 'undefined') return 'landing';
  return window.location.hash === '#console' ? 'console' : 'landing';
}

export default function App() {
  const [view, setView] = useState(getViewFromHash);
  const [activeTab, setActiveTab] = useState('triage');
  const [form, setForm] = useState(INITIAL_FORM_STATE);

  // Backend & Ticket State
  const [backendStatus, setBackendStatus] = useState('checking'); // checking | online | offline
  const [tickets, setTickets] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [isQueueLoading, setIsQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');

  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadTickets = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsQueueLoading(true);
    setQueueError('');
    try {
      const list = await fetchTickets();
      setTickets(list);
      setBackendStatus('online');
      setSelectedTicketId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list.length > 0 ? list[0].id : null;
      });
    } catch (err) {
      setBackendStatus('offline');
      setQueueError(
        err?.message ||
          'Unable to fetch ticket queue from GET /api/tickets. Start the FastAPI backend at http://127.0.0.1:8000.'
      );
    } finally {
      if (!silent) setIsQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleRefreshAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await loadTickets({ silent: false });
    } finally {
      setIsRefreshing(false);
    }
  }, [loadTickets]);

  const handleTabChange = useCallback(
    (tabId) => {
      setActiveTab(tabId);
      if (tabId === 'risk-overview') {
        loadTickets({ silent: false });
      }
    },
    [loadTickets]
  );

  const handleSelectTicketFromOverview = useCallback((ticket) => {
    if (!ticket) return;
    setSelectedTicketId(ticket.id);
    setActiveTab('triage');
  }, []);

  const handleTicketAnalyzed = useCallback(
    (newTicket) => {
      if (!newTicket) return;
      setTickets((prev) => {
        const filtered = prev.filter((t) => t.id !== newTicket.id);
        return [newTicket, ...filtered];
      });
      setSelectedTicketId(newTicket.id);
      setQueueError('');
      // Re-sync with backend queue shortly after so server-generated IDs/timestamps match
      loadTickets({ silent: true });
    },
    [loadTickets]
  );

  const selectedTicket = useMemo(() => {
    if (!selectedTicketId) return tickets[0] || null;
    return tickets.find((t) => t.id === selectedTicketId) || tickets[0] || null;
  }, [tickets, selectedTicketId]);

  const kpis = useMemo(() => {
    const totalTickets = tickets.length;
    if (totalTickets === 0) {
      return { totalTickets: 0, criticalCount: 0, avgRiskPct: 0 };
    }
    const criticalCount = tickets.filter(
      (t) =>
        t.churn_probability_pct >= 75 ||
        (t.risk_band || '').toLowerCase() === 'critical'
    ).length;
    const sumRisk = tickets.reduce(
      (acc, t) => acc + (Number(t.churn_probability_pct) || 0),
      0
    );
    return {
      totalTickets,
      criticalCount,
      avgRiskPct: sumRisk / totalTickets,
    };
  }, [tickets]);

  useEffect(() => {
    const syncViewFromHash = () => setView(getViewFromHash());
    window.addEventListener('hashchange', syncViewFromHash);
    window.addEventListener('popstate', syncViewFromHash);
    return () => {
      window.removeEventListener('hashchange', syncViewFromHash);
      window.removeEventListener('popstate', syncViewFromHash);
    };
  }, []);

  const handleEnterConsole = useCallback(() => {
    if (window.location.hash !== '#console') {
      window.location.hash = '#console';
    }
    setView('console');
  }, []);

  const handleRunCriticalDemo = useCallback(() => {
    setForm({ ...DEMO_TICKETS.criticalEnterprise });
    setActiveTab('triage');
    if (window.location.hash !== '#console') {
      window.location.hash = '#console';
    }
    setView('console');
  }, []);

  const handleGoToOverview = useCallback(() => {
    if (window.location.hash) {
      window.history.pushState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`
      );
    }
    setView('landing');
  }, []);

  const handleBackendPing = useCallback((isOnline) => {
    setBackendStatus(isOnline ? 'online' : 'offline');
  }, []);

  if (view === 'landing') {
    return (
      <LandingPage
        onEnterConsole={handleEnterConsole}
        onRunCriticalDemo={handleRunCriticalDemo}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <ConsoleHeader
        activeTab={activeTab}
        onTabChange={handleTabChange}
        kpis={kpis}
        backendStatus={backendStatus}
        isRefreshing={isRefreshing}
        onRefresh={handleRefreshAll}
        onOverview={handleGoToOverview}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === 'triage' && (
          <LiveTriageTab
            form={form}
            onFormChange={setForm}
            tickets={tickets}
            selectedTicket={selectedTicket}
            onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
            onTicketAnalyzed={handleTicketAnalyzed}
            onBackendPing={handleBackendPing}
            isQueueLoading={isQueueLoading}
            queueError={queueError}
          />
        )}

        {activeTab === 'risk-overview' && (
          <RiskOverviewTab
            tickets={tickets}
            isLoading={isQueueLoading}
            error={queueError}
            onSelectTicketForTriage={handleSelectTicketFromOverview}
            onGoToTriage={() => setActiveTab('triage')}
            onRetry={() => loadTickets({ silent: false })}
          />
        )}

        {activeTab === 'copilot' && (
          <CopilotTab onBackendPing={handleBackendPing} />
        )}
      </main>
    </div>
  );
}
