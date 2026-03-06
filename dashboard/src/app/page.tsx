"use client";

import { useEffect, useState, useCallback, useRef } from "react";

interface Ticket {
  id: number;
  issue_number: number;
  repo: string;
  title: string;
  state: string;
  plan_summary: string | null;
  questions: string | null;
  pr_url: string | null;
  created_at: string;
  updated_at: string;
}

interface Notification {
  id: number;
  ticket_id: number | null;
  event_type: string;
  message: string;
  created_at: string;
}

interface LogEntry {
  id: number;
  stream: string;
  content: string;
}

const STATE_BADGES: Record<string, { label: string; color: string }> = {
  queued: { label: "Queued", color: "bg-gray-500" },
  assessing: { label: "Assessing", color: "bg-blue-600" },
  assessed: { label: "Assessed", color: "bg-teal-600" },
  needs_clarification: { label: "Needs Clarification", color: "bg-yellow-600" },
  planning: { label: "Planning", color: "bg-purple-600" },
  plan_ready: { label: "Plan Ready", color: "bg-green-600" },
  approved: { label: "Approved", color: "bg-green-700" },
  implementing: { label: "Implementing", color: "bg-indigo-600" },
  pr_created: { label: "PR Created", color: "bg-emerald-600" },
  blocked: { label: "Blocked", color: "bg-red-600" },
  rejected: { label: "Rejected", color: "bg-gray-600" },
};

const isActiveState = (state: string) =>
  ["planning", "implementing", "assessing"].includes(state);

const STATE_SORT_ORDER: Record<string, number> = {
  assessed: 0,
  plan_ready: 1,
  needs_clarification: 2,
  assessing: 3,
  planning: 4,
  implementing: 5,
  queued: 6,
  approved: 7,
  pr_created: 8,
  blocked: 9,
  rejected: 10,
};

function sortTickets(tickets: Ticket[]): Ticket[] {
  return [...tickets].sort((a, b) => {
    const orderA = STATE_SORT_ORDER[a.state] ?? 99;
    const orderB = STATE_SORT_ORDER[b.state] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });
}

function TicketLogPanel({ ticketId, state }: { ticketId: number; state: string }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [collapsed, setCollapsed] = useState(!isActiveState(state));
  const [hasAnyLogs, setHasAnyLogs] = useState(isActiveState(state));
  const [loaded, setLoaded] = useState(false);
  const lastLogIdRef = useRef(0);

  // Check if logs exist (lightweight — only on mount for non-active tickets)
  useEffect(() => {
    if (isActiveState(state)) {
      setHasAnyLogs(true);
      return;
    }
    fetch(`/api/logs?ticket_id=${ticketId}&after=0`)
      .then((r) => (r.ok ? r.json() : []))
      .then((entries: LogEntry[]) => {
        setHasAnyLogs(entries.length > 0);
      });
  }, [ticketId, state]);

  // Load logs when expanded (or immediately for active tickets)
  useEffect(() => {
    if (collapsed && !isActiveState(state)) return;
    if (loaded && !isActiveState(state)) return;

    setLogs([]);
    lastLogIdRef.current = 0;

    fetch(`/api/logs?ticket_id=${ticketId}&after=0`)
      .then((r) => (r.ok ? r.json() : []))
      .then((entries: LogEntry[]) => {
        if (entries.length > 0) {
          setLogs(entries);
          lastLogIdRef.current = entries[entries.length - 1].id;
        }
        setLoaded(true);
      });
  }, [ticketId, collapsed, state]);

  // Poll for new logs while active and expanded
  useEffect(() => {
    if (!isActiveState(state) || collapsed) return;

    const interval = setInterval(async () => {
      const res = await fetch(`/api/logs?ticket_id=${ticketId}&after=${lastLogIdRef.current}`);
      if (!res.ok) return;
      const entries: LogEntry[] = await res.json();
      if (entries.length > 0) {
        setLogs((prev) => [...prev, ...entries]);
        lastLogIdRef.current = entries[entries.length - 1].id;
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [ticketId, state, collapsed]);

  // Auto-scroll log container to bottom (without scrolling the page)
  const logContainerRef = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (!collapsed && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, collapsed]);

  if (!hasAnyLogs) return null;

  return (
    <div className="mt-3 border-t border-gray-700 pt-3" onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200 transition-colors w-full"
      >
        <span className={`transition-transform ${collapsed ? "" : "rotate-90"}`}>&#9654;</span>
        <span>Output Log</span>
        {isActiveState(state) && (
          <span className="text-xs text-green-400 animate-pulse ml-auto">live</span>
        )}
      </button>
      {!collapsed && (
        <pre ref={logContainerRef} className="mt-2 text-xs font-mono whitespace-pre-wrap text-gray-300 bg-black p-3 rounded h-48 overflow-y-auto">
          {logs.map((l) => (
            <span key={l.id} className={l.stream === "stderr" ? "text-yellow-400" : l.stream === "hook" ? "text-cyan-400" : ""}>
              {l.content}
            </span>
          ))}
        </pre>
      )}
    </div>
  );
}

export default function Home() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [scanning, setScanning] = useState(false);
  const [pickIssue, setPickIssue] = useState("");
  const [actionInProgress, setActionInProgress] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    const [ticketsRes, notifRes] = await Promise.all([
      fetch("/api/tickets"),
      fetch("/api/notifications"),
    ]);
    if (ticketsRes.ok) setTickets(await ticketsRes.json());
    if (notifRes.ok) setNotifications(await notifRes.json());
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [fetchData]);

  useEffect(() => {
    if (selectedTicket) {
      const updated = tickets.find((t) => t.id === selectedTicket.id);
      if (updated) setSelectedTicket(updated);
    }
  }, [tickets, selectedTicket]);

  async function handleScan() {
    setScanning(true);
    await fetch("/api/scan", { method: "POST" });
    await fetchData();
    setScanning(false);
  }

  async function handleAddTicket() {
    const num = parseInt(pickIssue.trim().replace("#", ""));
    if (!num) return;
    await fetch("/api/add-ticket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ issue_number: num }),
    });
    setPickIssue("");
    await fetchData();
  }

  async function handleStart(id: number) {
    setActionInProgress(id);
    await fetch("/api/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleReset() {
    if (!confirm("Reset all tickets and notifications?")) return;
    await fetch("/api/reset", { method: "POST" });
    setSelectedTicket(null);
    await fetchData();
  }

  async function handleApprove(id: number) {
    setActionInProgress(id);
    await fetch("/api/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleReject(id: number) {
    setActionInProgress(id);
    await fetch("/api/reject", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleReassess(id: number) {
    setActionInProgress(id);
    await fetch("/api/reassess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  return (
    <main className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-bold">Automation Dashboard</h1>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={pickIssue}
              onChange={(e) => setPickIssue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddTicket()}
              placeholder="#issue"
              className="w-24 px-3 py-2 bg-gray-800 border border-gray-600 rounded-lg text-sm focus:outline-none focus:border-blue-500"
            />
            <button
              onClick={handleAddTicket}
              disabled={!pickIssue.trim()}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-lg font-medium transition-colors"
            >
              Add Ticket
            </button>
          </div>
          <button
            onClick={handleReset}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-medium transition-colors"
          >
            Reset
          </button>
          <button
            onClick={handleScan}
            disabled={scanning}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg font-medium transition-colors"
          >
            {scanning ? "Importing..." : "Import Tickets"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-8">
        {/* Ticket List */}
        <div className="col-span-2">
          <h2 className="text-lg font-semibold mb-4">Tickets</h2>
          {tickets.length === 0 ? (
            <p className="text-gray-500">No tickets yet. Click &quot;Import Tickets&quot; to start.</p>
          ) : (
            <div className="space-y-2">
              {sortTickets(tickets).map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => setSelectedTicket(ticket)}
                  className={`p-4 rounded-lg border cursor-pointer transition-colors ${
                    selectedTicket?.id === ticket.id
                      ? "border-blue-500 bg-gray-800"
                      : "border-gray-700 bg-gray-900 hover:bg-gray-800"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <a
                        href={`https://github.com/${ticket.repo}/issues/${ticket.issue_number}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-gray-400 hover:text-blue-400 font-mono text-sm"
                      >
                        #{ticket.issue_number}
                      </a>
                      <span className="font-medium">{ticket.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium ${
                          STATE_BADGES[ticket.state]?.color ?? "bg-gray-600"
                        }`}
                      >
                        {STATE_BADGES[ticket.state]?.label ?? ticket.state}
                      </span>
                    </div>
                  </div>

                  {/* Inline actions */}
                  <div className="mt-3 flex gap-2">
                    {ticket.state === "assessed" && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleStart(ticket.id); }}
                        disabled={actionInProgress === ticket.id}
                        className="px-3 py-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded text-sm font-medium transition-colors"
                      >
                        {actionInProgress === ticket.id ? "Planning..." : "Start"}
                      </button>
                    )}
                    {ticket.state === "plan_ready" && (
                      <>
                        {ticket.pr_url && (
                          <a
                            href={ticket.pr_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-sm font-medium transition-colors"
                          >
                            Review Plan PR
                          </a>
                        )}
                        <button
                          onClick={(e) => { e.stopPropagation(); handleApprove(ticket.id); }}
                          disabled={actionInProgress === ticket.id}
                          className="px-3 py-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 rounded text-sm font-medium transition-colors"
                        >
                          Implement
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleReject(ticket.id); }}
                          disabled={actionInProgress === ticket.id}
                          className="px-3 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded text-sm font-medium transition-colors"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {ticket.state === "needs_clarification" && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleReassess(ticket.id); }}
                        disabled={actionInProgress === ticket.id}
                        className="px-3 py-1 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 rounded text-sm font-medium transition-colors"
                      >
                        Re-assess
                      </button>
                    )}
                    {ticket.pr_url && (
                      <a
                        href={ticket.pr_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-sm font-medium transition-colors"
                      >
                        View PR
                      </a>
                    )}
                  </div>

                  {/* Inline log panel */}
                  <TicketLogPanel ticketId={ticket.id} state={ticket.state} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right sidebar */}
        <div className="space-y-8">
          {/* Detail Panel */}
          {selectedTicket && (
            <div>
              <h2 className="text-lg font-semibold mb-4">
                <a
                  href={`https://github.com/${selectedTicket.repo}/issues/${selectedTicket.issue_number}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-400 transition-colors"
                >
                  #{selectedTicket.issue_number}
                </a>{" "}
                Details
              </h2>
              <div className="p-4 rounded-lg border border-gray-700 bg-gray-900 space-y-4">
                <div>
                  <span className="text-sm text-gray-400">State</span>
                  <p>
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        STATE_BADGES[selectedTicket.state]?.color ?? "bg-gray-600"
                      }`}
                    >
                      {STATE_BADGES[selectedTicket.state]?.label ?? selectedTicket.state}
                    </span>
                  </p>
                </div>

                {selectedTicket.plan_summary && (
                  <div>
                    <span className="text-sm text-gray-400">
                      {selectedTicket.state === "assessed" ? "Assessment Summary" : selectedTicket.state === "pr_created" ? "Implementation Summary" : "Plan Summary"}
                    </span>
                    <pre className="mt-1 text-sm whitespace-pre-wrap text-gray-300 bg-gray-800 p-3 rounded">
                      {selectedTicket.plan_summary}
                    </pre>
                  </div>
                )}

                {selectedTicket.questions && (
                  <div>
                    <span className="text-sm text-gray-400">
                      {selectedTicket.state === "blocked" ? "Blocker" : "Questions"}
                    </span>
                    <pre className="mt-1 text-sm whitespace-pre-wrap text-gray-300 bg-gray-800 p-3 rounded">
                      {selectedTicket.questions}
                    </pre>
                  </div>
                )}

                {selectedTicket.pr_url && (
                  <div>
                    <span className="text-sm text-gray-400">Pull Request</span>
                    <p>
                      <a
                        href={selectedTicket.pr_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:underline text-sm"
                      >
                        {selectedTicket.pr_url}
                      </a>
                    </p>
                  </div>
                )}

                <div className="text-xs text-gray-500">
                  Updated: {new Date(selectedTicket.updated_at).toLocaleString()}
                </div>
              </div>
            </div>
          )}

          {/* Notifications */}
          <div>
            <h2 className="text-lg font-semibold mb-4">Notifications</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="text-gray-500 text-sm">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-lg border border-gray-800 bg-gray-900 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          STATE_BADGES[n.event_type]?.color ?? "bg-gray-500"
                        }`}
                      />
                      <span className="text-gray-300">{n.message}</span>
                    </div>
                    <span className="text-xs text-gray-500 mt-1 block">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
