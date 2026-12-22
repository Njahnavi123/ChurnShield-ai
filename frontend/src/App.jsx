import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ConsoleHeader from './components/ConsoleHeader.jsx';
import LiveTriageTab from './components/LiveTriageTab.jsx';
import BenchmarksTab from './components/BenchmarksTab.jsx';
import CopilotTab from './components/CopilotTab.jsx';
import { fetchMetrics, fetchTickets } from './lib/api.js';
import { INITIAL_FORM_STATE } from './lib/constants.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('triage');
  const [form, setForm] = useState(INITIAL_FORM_STATE);

  // Backend & Ticket State
  const [backendStatus, setBackendStatus] = useState('checking'); // checking | online | offline
  const [tickets, setTickets] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [isQueueLoading, setIsQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');

  // Metrics State
  const [metricsData, setMetricsData] = useState(null);
  const [isMetricsLoading, setIsMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState('');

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

  const loadMetrics = useCallback(async () => {
    setIsMetricsLoading(true);
    setMetricsError('');
    try {
      const data = await fetchMetrics();
      setMetricsData(data);
      setBackendStatus('online');
    } catch (err) {
      setMetricsError(
        err?.message || 'Unable to fetch benchmark metrics from GET /api/metrics.'
      );
    } finally {
      setIsMetricsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
    loadMetrics();
  }, [loadTickets, loadMetrics]);

  const handleRefreshAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([loadTickets({ silent: false }), loadMetrics()]);
    } finally {
      setIsRefreshing(false);
    }
  }, [loadTickets, loadMetrics]);

  const handleTabChange = useCallback(
    (tabId) => {
      setActiveTab(tabId);
      if (tabId === 'benchmarks' && !metricsData && !isMetricsLoading) {
        loadMetrics();
      }
    },
    [metricsData, isMetricsLoading, loadMetrics]
  );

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

  const handleBackendPing = useCallback((isOnline) => {
    setBackendStatus(isOnline ? 'online' : 'offline');
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <ConsoleHeader
        activeTab={activeTab}
        onTabChange={handleTabChange}
        kpis={kpis}
        backendStatus={backendStatus}
        isRefreshing={isRefreshing}
        onRefresh={handleRefreshAll}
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

        {activeTab === 'benchmarks' && (
          <BenchmarksTab
            metricsData={metricsData}
            isLoading={isMetricsLoading}
            error={metricsError}
            onRetry={loadMetrics}
          />
        )}

        {activeTab === 'copilot' && (
          <CopilotTab onBackendPing={handleBackendPing} />
        )}
      </main>
    </div>
  );
}
