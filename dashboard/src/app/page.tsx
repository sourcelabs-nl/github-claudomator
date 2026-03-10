"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import ReactMarkdown from "react-markdown";

interface Ticket {
  id: number;
  issue_number: number;
  repo: string;
  title: string;
  state: string;
  plan_summary: string | null;
  questions: string | null;
  pr_url: string | null;
  feedback: string | null;
  description: string | null;
  assessment_summary: string | null;
  implementation_summary: string | null;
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
  archived: { label: "Archived", color: "bg-gray-500" },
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
  archived: 11,
};

function getTicketStatusLine(ticket: Ticket): { icon: string; text: string; color: string } | null {
  if (ticket.state === "assessed") {
    return { icon: "\u2713", text: "Everything is clear, ready to create specs", color: "text-teal-600 dark:text-teal-400" };
  }
  if (ticket.state === "needs_clarification" && ticket.questions) {
    const count = ticket.questions.split("\n").filter((q) => q.trim()).length;
    return { icon: "?", text: `Please answer ${count === 1 ? "1 question" : `a few questions`}\u2002\u00b7\u2002${count} question${count === 1 ? "" : "s"} pending`, color: "text-yellow-600 dark:text-yellow-400" };
  }
  if (ticket.state === "assessing") {
    return { icon: "\u25CB", text: "Analyzing ticket\u2026", color: "text-blue-600 dark:text-blue-400" };
  }
  if (ticket.state === "planning") {
    return { icon: "\u25CB", text: "Creating specs\u2026", color: "text-purple-600 dark:text-purple-400" };
  }
  if (ticket.state === "implementing") {
    return { icon: "\u25CB", text: "Implementing\u2026", color: "text-indigo-600 dark:text-indigo-400" };
  }
  if (ticket.state === "plan_ready") {
    return { icon: "\u2713", text: "Plan ready for review", color: "text-green-600 dark:text-green-400" };
  }
  if (ticket.state === "pr_created") {
    return { icon: "\u2713", text: "Implementation complete, PR ready for review", color: "text-emerald-600 dark:text-emerald-400" };
  }
  if (ticket.state === "blocked") {
    return { icon: "!", text: "Blocked \u2014 needs attention", color: "text-red-600 dark:text-red-400" };
  }
  return null;
}

interface MenuAction {
  label: string;
  onClick: () => void;
  href?: undefined;
}

interface MenuLink {
  label: string;
  href: string;
  onClick?: undefined;
}

type MenuItem = MenuAction | MenuLink;

function TicketMenu({ items, size = "sm" }: { items: MenuItem[]; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        className={`bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 font-medium transition-colors text-gray-600 dark:text-gray-300 ${size === "md" ? "px-4 py-2 rounded-lg" : "px-3 py-1 rounded text-sm"}`}
      >
        &#8943;
      </button>
      {open && (
        <div className="absolute left-0 bottom-full mb-1 w-44 bg-white border border-gray-200 dark:bg-gray-800 dark:border-gray-600 rounded-lg shadow-xl z-10 py-1">
          {items.map((item, i) =>
            item.href ? (
              <a
                key={i}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.stopPropagation(); setOpen(false); }}
                className="flex items-center px-3 h-9 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
              >
                {item.label}
              </a>
            ) : (
              <button
                key={i}
                onClick={(e) => { e.stopPropagation(); setOpen(false); item.onClick?.(); }}
                className="flex items-center w-full text-left px-3 h-9 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
              >
                {item.label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

function NotificationBell({ notifications, onClear }: { notifications: Notification[]; onClear: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [open]);

  const badgeText = notifications.length > 99 ? "99+" : `${notifications.length}`;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative px-3 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-lg transition-colors"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 text-gray-600 dark:text-gray-300">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
        </svg>
        {notifications.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
            {badgeText}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-80 bg-white border border-gray-200 dark:bg-gray-800 dark:border-gray-600 rounded-lg shadow-xl z-10">
          <div className="px-3 py-2 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">Notifications</span>
            {notifications.length > 0 && (
              <button
                onClick={onClear}
                className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              >
                Clear all
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-gray-400 dark:text-gray-500 text-sm p-3">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="px-3 py-2 border-b border-gray-200 dark:border-gray-700 last:border-b-0 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        STATE_BADGES[n.event_type]?.color ?? "bg-gray-500"
                      }`}
                    />
                    <span className="text-gray-700 dark:text-gray-300">{n.message}</span>
                  </div>
                  <span className="text-xs text-gray-400 dark:text-gray-500 mt-1 block">
                    {new Date(n.created_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function sortTickets(tickets: Ticket[], prevOrder: number[]): Ticket[] {
  // If the set of ticket IDs hasn't changed, preserve the previous order
  const currentIds = new Set(tickets.map((t) => t.id));
  const prevIds = new Set(prevOrder);
  const sameSet = currentIds.size === prevIds.size && [...currentIds].every((id) => prevIds.has(id));

  if (sameSet && prevOrder.length > 0) {
    const orderMap = new Map(prevOrder.map((id, idx) => [id, idx]));
    return [...tickets].sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));
  }

  // Tickets changed — compute fresh sort
  return [...tickets].sort((a, b) => {
    const orderA = STATE_SORT_ORDER[a.state] ?? 99;
    const orderB = STATE_SORT_ORDER[b.state] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });
}

function TicketLogPanel({ ticketId, state }: { ticketId: number; state: string }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [collapsed, setCollapsed] = useState(true);
  const [hasAnyLogs, setHasAnyLogs] = useState(isActiveState(state));
  const lastLogIdRef = useRef(0);
  const [refreshCounter, setRefreshCounter] = useState(0);

  // Check if logs exist (lightweight — only for non-active tickets)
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

  // Load logs when expanded
  useEffect(() => {
    if (collapsed) return;

    setLogs([]);
    lastLogIdRef.current = 0;

    fetch(`/api/logs?ticket_id=${ticketId}&after=0`)
      .then((r) => (r.ok ? r.json() : []))
      .then((entries: LogEntry[]) => {
        if (entries.length > 0) {
          setLogs(entries);
          lastLogIdRef.current = entries[entries.length - 1].id;
        }
      });
  }, [ticketId, collapsed, refreshCounter]);

  // Poll for new logs while expanded and active
  useEffect(() => {
    if (collapsed || !isActiveState(state)) return;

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

  const isLive = isActiveState(state);

  return (
    <div className="mt-3" onClick={(e) => e.stopPropagation()}>
      <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${collapsed ? "" : "rotate-90"}`}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
          <span className="ml-2 text-xs font-medium text-gray-500 dark:text-gray-400">Output Log</span>
          <span className="ml-auto flex items-center gap-1.5">
            {isLive && (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                </span>
                <span className="text-[10px] font-medium text-green-500 dark:text-green-400">LIVE</span>
              </>
            )}
            {!collapsed && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  setRefreshCounter((c) => c + 1);
                }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); setRefreshCounter((c) => c + 1); } }}
                className="ml-1 p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors cursor-pointer"
                title="Refresh logs"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.992 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182M20.015 4.356v4.992" />
                </svg>
              </span>
            )}
          </span>
        </button>
        {!collapsed && (
          <pre
            ref={logContainerRef}
            className="text-xs font-mono whitespace-pre-wrap text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-black/50 px-3 py-2 h-56 overflow-y-auto border-t border-gray-200 dark:border-gray-700"
          >
            {logs.map((l) => (
              <span key={l.id} className={l.stream === "stderr" ? "text-yellow-600 dark:text-yellow-400" : l.stream === "hook" ? "text-cyan-600 dark:text-cyan-400" : ""}>
                {l.content}
              </span>
            ))}
          </pre>
        )}
      </div>
    </div>
  );
}

function ClarificationSection({ questions, feedback, isBlocker }: { questions: string; feedback: string | null; isBlocker: boolean }) {
  const label = isBlocker ? "Blocker" : feedback ? "Questions & Feedback" : "Questions";

  // Build markdown content
  let content = "";
  if (feedback) {
    // Parse Q&A pairs from feedback format: "Q: ...\nA: ..."
    const feedbackLines = feedback.split("\n");
    const qaPairs: { q: string; a: string }[] = [];
    for (let i = 0; i < feedbackLines.length; i++) {
      const line = feedbackLines[i];
      if (line.startsWith("Q: ")) {
        const nextLine = feedbackLines[i + 1];
        qaPairs.push({
          q: line.slice(3),
          a: nextLine?.startsWith("A: ") ? nextLine.slice(3) : "",
        });
        if (nextLine?.startsWith("A: ")) i++;
      }
    }

    if (qaPairs.length > 0) {
      content = qaPairs.map((qa) => `**Q:** ${qa.q}\n\n**A:** ${qa.a}`).join("\n\n---\n\n");
    } else {
      content = `**Questions:**\n\n${questions}\n\n**Feedback:**\n\n${feedback}`;
    }
  } else {
    const questionList = questions.split("\n").filter((q) => q.trim());
    content = questionList.map((q, i) => `${i + 1}. ${q}`).join("\n");
  }

  return (
    <div>
      <span className="text-sm text-gray-500 dark:text-gray-400">{label}</span>
      <div className="mt-1 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 p-3 rounded prose prose-sm dark:prose-invert max-w-none max-h-64 overflow-y-auto">
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  );
}

function ImplementDialog({ title, onSubmit, onClose }: {
  title: string;
  onSubmit: (instructions?: string) => void;
  onClose: () => void;
}) {
  const [instructions, setInstructions] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="bg-white border border-gray-200 dark:bg-gray-900 dark:border-gray-700 rounded-xl shadow-2xl w-full max-w-lg mx-4 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="font-semibold text-lg">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none">&times;</button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Instructions <span className="font-normal text-gray-400">(optional)</span>
          </label>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Any specific instructions for the implementation..."
            rows={4}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-800 dark:text-gray-200 p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSubmit(instructions.trim() || undefined)}
            className="px-4 py-2 text-sm font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors"
          >
            {title}
          </button>
        </div>
      </div>
    </div>
  );
}

function FeedbackDialog({ ticket, onSubmit, onClose, disabled }: {
  ticket: Ticket;
  onSubmit: (feedback: string) => void;
  onClose: () => void;
  disabled: boolean;
}) {
  const questionList = (ticket.questions ?? "").split("\n").filter((q) => q.trim());
  const hasQuestions = ticket.state === "needs_clarification" && questionList.length > 0;
  const [currentStep, setCurrentStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => questionList.map(() => ""));
  const [guidance, setGuidance] = useState("");

  const allQuestionsAnswered = !hasQuestions || answers.every((a) => a.trim());

  function handleSubmit() {
    if (hasQuestions) {
      onSubmit(questionList.map((q, i) => `Q: ${q}\nA: ${answers[i].trim()}`).join("\n\n"));
    } else {
      onSubmit(guidance.trim());
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="bg-white border border-gray-200 dark:bg-gray-900 dark:border-gray-700 rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="font-semibold text-lg">
            Feedback for #{ticket.issue_number}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none">&times;</button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-5 overflow-y-auto flex-1">
          {hasQuestions ? (
            <div className="space-y-3">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Question {currentStep + 1} of {questionList.length}</span>

              {/* Progress dots */}
              <div className="flex items-center gap-1">
                {questionList.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentStep(i)}
                    className={`h-1.5 rounded-full transition-all ${
                      i === currentStep ? "w-6 bg-blue-500" : answers[i]?.trim() ? "w-3 bg-green-500" : "w-3 bg-gray-300 dark:bg-gray-600"
                    }`}
                  />
                ))}
              </div>

              {/* Current question */}
              <p className="text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 p-3 rounded">{questionList[currentStep]}</p>

              {/* Answer */}
              <textarea
                value={answers[currentStep]}
                onChange={(e) => setAnswers((prev) => { const next = [...prev]; next[currentStep] = e.target.value; return next; })}
                placeholder="Your answer..."
                rows={2}
                autoFocus
                className="w-full px-3 py-2 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-y"
              />

            </div>
          ) : (
            <div className="space-y-2">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Guidance</span>
              <textarea
                value={guidance}
                onChange={(e) => setGuidance(e.target.value)}
                placeholder="Provide context or direction for the re-assessment..."
                rows={4}
                autoFocus
                className="w-full px-3 py-2 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-y"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            {hasQuestions && currentStep > 0 && (
              <button
                onClick={() => setCurrentStep(currentStep - 1)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-lg text-sm font-medium transition-colors"
              >
                Back
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-lg text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            {hasQuestions && currentStep < questionList.length - 1 ? (
              <button
                onClick={() => setCurrentStep(currentStep + 1)}
                disabled={!answers[currentStep]?.trim()}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg text-sm font-medium text-white transition-colors"
              >
                Next
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={(hasQuestions ? !allQuestionsAnswered : !guidance.trim()) || disabled}
                className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 rounded-lg text-sm font-medium text-white transition-colors"
              >
                {disabled ? "Re-assessing..." : "Submit & Re-assess"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [projectName, setProjectName] = useState<string>("Tickets");
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [scanning, setScanning] = useState(false);
  const [darkMode, setDarkMode] = useState(true);

  const [actionInProgress, setActionInProgress] = useState<{ id: number; action: string } | null>(null);
  const [feedbackDialogTicket, setFeedbackDialogTicket] = useState<Ticket | null>(null);
  const [implementDialogTicket, setImplementDialogTicket] = useState<{ id: number; title: string; action: "approve" | "retry" } | null>(null);
  const ticketOrderRef = useRef<number[]>([]);

  // Initialize dark mode from localStorage and sync to <html>
  useEffect(() => {
    const stored = localStorage.getItem("theme");
    const isDark = stored ? stored === "dark" : true;
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  function toggleDarkMode() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }

  const fetchData = useCallback(async () => {
    const [ticketsRes, notifRes] = await Promise.all([
      fetch("/api/tickets"),
      fetch("/api/notifications"),
    ]);
    if (ticketsRes.ok) setTickets(await ticketsRes.json());
    if (notifRes.ok) setNotifications(await notifRes.json());
  }, []);

  useEffect(() => {
    fetch("/api/config").then(res => res.ok ? res.json() : null).then(data => {
      if (data?.projectName) setProjectName(data.projectName);
    });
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


  const isAction = (id: number, action: string) =>
    actionInProgress?.id === id && actionInProgress.action === action;
  const isAnyAction = (id: number) => actionInProgress?.id === id;

  async function handleStart(id: number) {
    setActionInProgress({ id, action: "start" });
    await fetch("/api/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  function renderTicketActions(ticket: Ticket) {
    return (
      <div className="flex items-center gap-2">
        {ticket.state === "assessed" && (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); handleStart(ticket.id); }}
              disabled={isAnyAction(ticket.id)}
              className="px-3 py-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded text-sm font-medium text-white transition-colors"
            >
              {isAction(ticket.id, "start") ? "Planning..." : "Start"}
            </button>
            <TicketMenu items={[
              { label: "Provide Feedback", onClick: () => setFeedbackDialogTicket(ticket) },
              { label: "Re-assess", onClick: () => handleReassess(ticket.id) },
              { label: "Sync with GitHub", onClick: () => handleSync(ticket.id) },
            ]} />
          </>
        )}
        {ticket.state === "needs_clarification" && (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); setFeedbackDialogTicket(ticket); }}
              disabled={isAnyAction(ticket.id)}
              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded text-sm font-medium text-white transition-colors"
            >
              {isAction(ticket.id, "reassess") ? "Re-assessing..." : "Provide Feedback"}
            </button>
            <TicketMenu items={[
              { label: "Re-assess", onClick: () => handleReassess(ticket.id) },
              { label: "Sync with GitHub", onClick: () => handleSync(ticket.id) },
            ]} />
          </>
        )}
        {ticket.state === "plan_ready" && (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); setImplementDialogTicket({ id: ticket.id, title: "Implement", action: "approve" }); }}
              disabled={isAnyAction(ticket.id)}
              className="px-3 py-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 rounded text-sm font-medium text-white transition-colors"
            >
              Implement
            </button>
            <TicketMenu items={[
              ...(ticket.pr_url ? [{ label: "Review Plan PR", href: ticket.pr_url }] : []),
              { label: "Reject", onClick: () => handleReject(ticket.id) },
              { label: "Restart", onClick: () => handleRestart(ticket.id) },
              { label: "Sync with GitHub", onClick: () => handleSync(ticket.id) },
            ]} />
          </>
        )}
        {ticket.state === "blocked" && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation();
                const retryTitle = (ticket.pr_url || ticket.implementation_summary) ? "Retry Implement" : ticket.plan_summary ? "Retry Plan" : "Retry Assess";
                setImplementDialogTicket({ id: ticket.id, title: retryTitle, action: "retry" });
              }}
              disabled={isAnyAction(ticket.id)}
              className="px-3 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded text-sm font-medium text-white transition-colors"
            >
              {isAction(ticket.id, "retry")
                ? "Retrying..."
                : (ticket.pr_url || ticket.implementation_summary) ? "Retry Implement" : ticket.plan_summary ? "Retry Plan" : "Retry Assess"}
            </button>
            <TicketMenu items={[
              { label: "Restart", onClick: () => handleRestart(ticket.id) },
              { label: "Sync with GitHub", onClick: () => handleSync(ticket.id) },
            ]} />
          </>
        )}
        {isActiveState(ticket.state) && (
          <button
            onClick={(e) => { e.stopPropagation(); handleInterrupt(ticket.id); }}
            disabled={isAction(ticket.id, "interrupt")}
            className="px-3 py-1 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 rounded text-sm font-medium text-white transition-colors"
          >
            {isAction(ticket.id, "interrupt") ? "Interrupting..." : "Interrupt"}
          </button>
        )}
        {ticket.state === "pr_created" && (
          <>
            {ticket.pr_url && (
              <a
                href={ticket.pr_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 rounded text-sm font-medium text-white transition-colors"
              >
                Review PR
              </a>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); handleArchive(ticket.id); }}
              disabled={isAnyAction(ticket.id)}
              className="px-3 py-1 bg-gray-500 hover:bg-gray-600 disabled:opacity-50 rounded text-sm font-medium text-white transition-colors"
            >
              {isAction(ticket.id, "archive") ? "Archiving..." : "Archive"}
            </button>
            <TicketMenu items={[
              { label: "Provide Feedback", onClick: () => setFeedbackDialogTicket(ticket) },
              { label: "Re-implement", onClick: () => setImplementDialogTicket({ id: ticket.id, title: "Re-implement", action: "retry" }) },
              { label: "Restart", onClick: () => handleRestart(ticket.id) },
              { label: "Sync with GitHub", onClick: () => handleSync(ticket.id) },
            ]} />
          </>
        )}
        {["queued", "rejected", "archived"].includes(ticket.state) && (
          <TicketMenu items={[
            { label: "Sync with GitHub", onClick: () => handleSync(ticket.id) },
          ]} />
        )}
      </div>
    );
  }

  async function handleClearNotifications() {
    await fetch("/api/notifications", { method: "DELETE" });
    await fetchData();
  }

  async function handleReset() {
    if (!confirm("Reset all tickets and notifications?")) return;
    await fetch("/api/reset", { method: "POST" });
    setSelectedTicket(null);
    await fetchData();
  }

  async function handleApprove(id: number, instructions?: string) {
    setActionInProgress({ id, action: "approve" });
    setImplementDialogTicket(null);
    await fetch("/api/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, instructions: instructions || undefined }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleReject(id: number) {
    setActionInProgress({ id, action: "reject" });
    await fetch("/api/reject", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleReassess(id: number, feedback?: string) {
    setActionInProgress({ id, action: "reassess" });
    setFeedbackDialogTicket(null);
    await fetch("/api/reassess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, feedback: feedback?.trim() || undefined }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleRetry(id: number, instructions?: string) {
    setActionInProgress({ id, action: "retry" });
    setImplementDialogTicket(null);
    await fetch("/api/retry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, instructions: instructions || undefined }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleRestart(id: number) {
    if (!confirm("Restart this ticket? This will delete the local worktree and branch.")) return;
    setActionInProgress({ id, action: "restart" });
    const res = await fetch("/api/restart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.warning) {
        alert(data.warning);
      }
    }
    await fetchData();
    setActionInProgress(null);
  }

  async function handleInterrupt(id: number) {
    setActionInProgress({ id, action: "interrupt" });
    await fetch("/api/interrupt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleArchive(id: number) {
    setActionInProgress({ id, action: "archive" });
    await fetch("/api/archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  async function handleSync(id: number) {
    setActionInProgress({ id, action: "sync" });
    await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await fetchData();
    setActionInProgress(null);
  }

  return (
    <main className="p-8 max-w-[1920px] mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">GitHub Claudomator</h1>
          <p className="text-sm text-gray-400 dark:text-gray-500">From issue to PR while you sip coffee</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleScan}
            disabled={scanning}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg font-medium text-white transition-colors"
          >
            {scanning ? "Refreshing..." : "Refresh"}
          </button>
          <NotificationBell notifications={notifications} onClear={handleClearNotifications} />
          <button
            onClick={toggleDarkMode}
            className="px-3 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-lg transition-colors"
            title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 text-gray-600 dark:text-gray-300">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 text-gray-600 dark:text-gray-300">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
              </svg>
            )}
          </button>
          <TicketMenu size="md" items={[
            { label: "Reset All", onClick: handleReset },
          ]} />
        </div>
      </div>

      <div className={`grid gap-8 ${selectedTicket ? "grid-cols-3" : "grid-cols-1"}`}>
        {/* Ticket List */}
        <div className={selectedTicket ? "col-span-2" : ""}>
          <h2 className="text-lg font-semibold mb-4">{projectName}</h2>
          {tickets.length === 0 ? (
            <p className="text-gray-400 dark:text-gray-500">No tickets yet. Click &quot;Refresh&quot; to start.</p>
          ) : (
            <div className="space-y-2">
              {(() => {
                const sorted = sortTickets(tickets, ticketOrderRef.current);
                ticketOrderRef.current = sorted.map((t) => t.id);
                return sorted;
              })().map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => setSelectedTicket(ticket)}
                  className={`p-4 rounded-lg border cursor-pointer transition-colors ${
                    selectedTicket?.id === ticket.id
                      ? "border-blue-500 bg-blue-50 dark:bg-gray-800"
                      : "border-gray-200 bg-white hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:hover:bg-gray-800"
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
                        className={`px-2 py-1 rounded text-xs font-medium text-white ${
                          STATE_BADGES[ticket.state]?.color ?? "bg-gray-600"
                        }`}
                      >
                        {STATE_BADGES[ticket.state]?.label ?? ticket.state}
                      </span>
                    </div>
                  </div>

                  {/* Status line */}
                  {(() => {
                    const status = getTicketStatusLine(ticket);
                    return status ? (
                      <p className={`mt-2 text-xs ${status.color}`}>
                        <span className="inline-block w-4 text-center mr-1">{status.icon}</span>
                        {status.text}
                      </p>
                    ) : null;
                  })()}

                  {/* Inline actions */}
                  <div className="mt-3">
                    {renderTicketActions(ticket)}
                  </div>

                  {/* Inline log panel */}
                  <TicketLogPanel ticketId={ticket.id} state={ticket.state} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right sidebar */}
        {selectedTicket && (
        <div className="space-y-8">
          {/* Detail Panel */}
          {selectedTicket && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <h2 className="text-lg font-semibold shrink-0">
                    <a
                      href={`https://github.com/${selectedTicket.repo}/issues/${selectedTicket.issue_number}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      #{selectedTicket.issue_number} {selectedTicket.title}
                    </a>
                  </h2>
                </div>
                <button
                  onClick={() => setSelectedTicket(null)}
                  className="text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none transition-colors shrink-0"
                >
                  &times;
                </button>
              </div>
              <div className="p-4 rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {renderTicketActions(selectedTicket)}
                  <span className="ml-auto flex items-center gap-2">
                    {selectedTicket.state === "blocked" && selectedTicket.questions && (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 text-amber-500 cursor-help">
                        <title>{selectedTicket.questions}</title>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
                      </svg>
                    )}
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium text-white ${
                        STATE_BADGES[selectedTicket.state]?.color ?? "bg-gray-600"
                      }`}
                    >
                      {STATE_BADGES[selectedTicket.state]?.label ?? selectedTicket.state}
                    </span>
                  </span>
                </div>

                {selectedTicket.pr_url && (
                  <div>
                    <span className="text-sm text-gray-500 dark:text-gray-400">Pull Request</span>
                    <p>
                      <a
                        href={selectedTicket.pr_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 dark:text-blue-400 hover:underline text-sm"
                      >
                        {selectedTicket.pr_url.replace(/^https?:\/\/github\.com\//, "")}
                      </a>
                    </p>
                  </div>
                )}

                {selectedTicket.description && (
                  <div>
                    <span className="text-sm text-gray-500 dark:text-gray-400">Description</span>
                    <p className="mt-1 text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 p-3 rounded max-h-64 overflow-y-auto">
                      {selectedTicket.description}
                    </p>
                  </div>
                )}


                {selectedTicket.assessment_summary?.trim() && (
                  <div>
                    <span className="text-sm text-gray-500 dark:text-gray-400">Assessment Summary</span>
                    <div className="mt-1 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 p-3 rounded prose prose-sm dark:prose-invert max-w-none max-h-64 overflow-y-auto">
                      <ReactMarkdown>{selectedTicket.assessment_summary}</ReactMarkdown>
                    </div>
                  </div>
                )}

                {selectedTicket.plan_summary?.trim() && (
                  <div>
                    <span className="text-sm text-gray-500 dark:text-gray-400">Plan Summary</span>
                    <div className="mt-1 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 p-3 rounded prose prose-sm dark:prose-invert max-w-none max-h-64 overflow-y-auto">
                      <ReactMarkdown>{selectedTicket.plan_summary}</ReactMarkdown>
                    </div>
                  </div>
                )}

                {selectedTicket.implementation_summary?.trim() && (
                  <div>
                    <span className="text-sm text-gray-500 dark:text-gray-400">Implementation Summary</span>
                    <div className="mt-1 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 p-3 rounded prose prose-sm dark:prose-invert max-w-none max-h-64 overflow-y-auto">
                      <ReactMarkdown>{selectedTicket.implementation_summary}</ReactMarkdown>
                    </div>
                  </div>
                )}

                {selectedTicket.questions && (selectedTicket.state === "needs_clarification" || selectedTicket.feedback || selectedTicket.state === "pr_created" || selectedTicket.state === "archived") && (
                  <ClarificationSection
                    questions={selectedTicket.questions}
                    feedback={selectedTicket.feedback}
                    isBlocker={selectedTicket.state === "blocked"}
                  />
                )}

                <div className="text-xs text-gray-400 dark:text-gray-500 flex items-center gap-3">
                  <span>Created: {new Date(selectedTicket.created_at).toLocaleString()}</span>
                  <span>&middot;</span>
                  <span>Updated: {new Date(selectedTicket.updated_at).toLocaleString()}</span>
                </div>

                <TicketLogPanel ticketId={selectedTicket.id} state={selectedTicket.state} />

              </div>
            </div>
          )}

        </div>
        )}
      </div>
      {/* Feedback dialog */}
      {feedbackDialogTicket && (
        <FeedbackDialog
          ticket={feedbackDialogTicket}
          onSubmit={(feedback) => handleReassess(feedbackDialogTicket.id, feedback)}
          onClose={() => setFeedbackDialogTicket(null)}
          disabled={isAnyAction(feedbackDialogTicket.id)}
        />
      )}
      {/* Implement instructions dialog */}
      {implementDialogTicket && (
        <ImplementDialog
          title={implementDialogTicket.title}
          onSubmit={(instructions) => {
            if (implementDialogTicket.action === "approve") {
              handleApprove(implementDialogTicket.id, instructions);
            } else {
              handleRetry(implementDialogTicket.id, instructions);
            }
          }}
          onClose={() => setImplementDialogTicket(null)}
        />
      )}
    </main>
  );
}
