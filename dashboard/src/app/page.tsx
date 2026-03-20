"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import ReactMarkdown from "react-markdown";
import * as Popover from "@radix-ui/react-popover";

const mdComponents = {
  h1: ({ children, ...props }: React.ComponentPropsWithoutRef<"h4">) => <h4 className="text-xs font-semibold" {...props}>{children}</h4>,
  h2: ({ children, ...props }: React.ComponentPropsWithoutRef<"h4">) => <h4 className="text-xs font-semibold" {...props}>{children}</h4>,
  h3: ({ children, ...props }: React.ComponentPropsWithoutRef<"h5">) => <h5 className="text-xs font-semibold" {...props}>{children}</h5>,
  h4: ({ children, ...props }: React.ComponentPropsWithoutRef<"h6">) => <h6 className="text-xs font-medium" {...props}>{children}</h6>,
};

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
  complexity: string | null;
  openspec_available: string | null;
  pid: number | null;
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
  ready: { label: "Ready", color: "bg-cyan-600" },
  queued: { label: "Queued", color: "bg-gray-500" },
  assessing: { label: "Assessing", color: "bg-blue-600" },
  assessed: { label: "Assessed", color: "bg-teal-600" },
  needs_clarification: { label: "Needs Clarification", color: "bg-yellow-600" },
  planning: { label: "Planning", color: "bg-purple-600" },
  planned: { label: "Planned", color: "bg-green-600" },
  approved: { label: "Approved", color: "bg-green-700" },
  implementing: { label: "Implementing", color: "bg-indigo-600" },
  implemented: { label: "Implemented", color: "bg-emerald-600" },
  blocked: { label: "Blocked", color: "bg-red-600" },

  dismissed: { label: "Dismissed", color: "bg-gray-400" },
  archived: { label: "Archived", color: "bg-gray-500" },
  unavailable: { label: "Taken", color: "bg-gray-400" },
};

const isActiveState = (state: string, pid?: number | null) =>
  ["planning", "implementing", "assessing"].includes(state) || (pid != null && pid > 0);

const STATE_SORT_ORDER: Record<string, number> = {
  assessed: 0,
  planned: 1,
  needs_clarification: 2,
  ready: 3,
  assessing: 4,
  planning: 5,
  implementing: 6,
  queued: 7,
  approved: 8,
  implemented: 9,
  blocked: 10,
  dismissed: 11,
  unavailable: 12,
  archived: 13,
};

function getTicketStatusLine(ticket: Ticket): string | null {
  if (ticket.state === "assessed") {
    const isOpenSpec = ticket.openspec_available === "true";
    const isComplex = ticket.complexity === "complex";
    if (isComplex && isOpenSpec) return "Assessment complete. Complex ticket with OpenSpec available. Plan first to generate a structured specification before implementing.";
    if (isComplex) return "Assessment complete. Complex ticket without OpenSpec. Consider planning first to break it down, or implement directly with careful instructions.";
    if (isOpenSpec) return "Assessment complete. Simple ticket — implement directly for a quick turnaround, or plan if you want a structured approach.";
    return "Assessment complete. Simple and straightforward — implement directly for the fastest turnaround.";
  }
  if (ticket.state === "needs_clarification" && ticket.questions) {
    const count = ticket.questions.split("\n").filter((q) => q.trim()).length;
    return `${count} question${count === 1 ? "" : "s"} need${count === 1 ? "s" : ""} answering. Click Answer Questions to respond.`;
  }
  if (ticket.state === "assessing") return "Claude is analyzing the ticket and codebase\u2026";
  if (ticket.state === "planning") return "Claude is generating OpenSpec plan artifacts\u2026";
  if (ticket.state === "implementing") return "Claude is implementing the plan and running tests\u2026";
  if (ticket.state === "ready") return "Ready to claim. Click Claim to start assessment.";
  if (ticket.state === "unavailable") return "This ticket is no longer available.";
  if (ticket.state === "planned") return "Plan is ready. Review the PR, then click Implement to start.";
  if (ticket.state === "implemented") return "Implementation complete. Review the PR and merge or archive.";
  if (ticket.state === "blocked") {
    const reason = ticket.questions?.split("\n").find((l) => l.trim())?.trim() ?? "Unknown error";
    const short = reason.length > 120 ? reason.slice(0, 120) + "\u2026" : reason;
    return `Blocked: ${short}`;
  }
  return null;
}

interface MenuAction {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  href?: undefined;
}

interface MenuLink {
  label: string;
  icon?: React.ReactNode;
  href: string;
  onClick?: undefined;
}

type MenuItem = MenuAction | MenuLink;

const Spinner = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={`${className} animate-spin`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
);

const menuIcons = {
  sync: <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>,
  restart: <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" /></svg>,
  dismiss: <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636" /></svg>,
};

function TicketMenu({ items, size = "sm", align = "left" }: { items: MenuItem[]; size?: "sm" | "md"; align?: "left" | "right" }) {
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
        className={`bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 font-medium transition-colors text-gray-600 dark:text-gray-300 ${size === "md" ? "px-4 py-2 rounded-lg" : "px-2 py-1 rounded text-xs"}`}
      >
        &#8943;
      </button>
      {open && (
        <div className={`absolute ${align === "right" ? "right-0" : "left-0"} top-full mt-1 w-52 bg-white border border-gray-200 dark:bg-gray-800 dark:border-gray-600 rounded-lg shadow-xl z-10 py-1`}>
          {items.map((item, i) =>
            item.href ? (
              <a
                key={i}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => { e.stopPropagation(); setOpen(false); }}
                className="flex items-center gap-2 px-3 h-9 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
              >
                {item.icon}
                {item.label}
              </a>
            ) : (
              <button
                key={i}
                onClick={(e) => { e.stopPropagation(); setOpen(false); item.onClick?.(); }}
                className="flex items-center gap-2 w-full text-left px-3 h-9 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
              >
                {item.icon}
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

function TicketLogPanel({ ticketId, state, pid, variant = "default", defaultOpen = false, height = "h-56" }: { ticketId: number; state: string; pid?: number | null; variant?: "default" | "terminal"; defaultOpen?: boolean; height?: string }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [collapsed, setCollapsed] = useState(!defaultOpen);
  const [hasAnyLogs, setHasAnyLogs] = useState(isActiveState(state, pid));
  const lastLogIdRef = useRef(0);
  const [refreshCounter, setRefreshCounter] = useState(0);

  // Check if logs exist (lightweight — only for non-active tickets)
  useEffect(() => {
    if (isActiveState(state, pid)) {
      setHasAnyLogs(true);
      return;
    }
    fetch(`/api/logs?ticket_id=${ticketId}&after=0`)
      .then((r) => (r.ok ? r.json() : []))
      .then((entries: LogEntry[]) => {
        setHasAnyLogs(entries.length > 0);
      });
  }, [ticketId, state, pid]);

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
    if (collapsed || !isActiveState(state, pid)) return;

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
  }, [ticketId, state, pid, collapsed]);

  // Auto-scroll log container to bottom (without scrolling the page)
  const logContainerRef = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (!collapsed && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, collapsed]);

  if (!hasAnyLogs) return null;

  const isLive = isActiveState(state, pid);

  return (
    <div className="mt-5" onClick={(e) => e.stopPropagation()}>
      <div className={`rounded-lg overflow-hidden ${variant === "terminal" ? "border border-gray-300 dark:border-gray-700" : "border border-gray-200 dark:border-gray-700"}`}>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={`flex items-center w-full px-3 transition-colors ${
            variant === "terminal"
              ? "py-1.5 bg-gray-100 dark:bg-gray-800/50 hover:bg-gray-200 dark:hover:bg-gray-700"
              : "py-2 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800"
          }`}
        >
          {variant === "terminal" ? (
            <>
              <div className="flex items-center gap-1.5 mr-3">
                <span className={`w-2.5 h-2.5 rounded-full ${isLive ? "bg-green-500" : "bg-red-500"}`} />
              </div>
              <span className="text-[10px] font-mono font-medium text-gray-500 dark:text-gray-400">output ({isLive ? "live" : "idle"})</span>
            </>
          ) : (
            <>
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
            </>
          )}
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
                className={`ml-1 p-0.5 rounded transition-colors cursor-pointer ${
                  variant === "terminal"
                    ? "hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                    : "hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                }`}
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
            className={`text-[10px] leading-relaxed font-mono whitespace-pre-wrap text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-black/50 px-3 py-2 ${height} overflow-y-auto border-t border-gray-200 dark:border-gray-700`}
          >
            {logs.map((l) => (
              <span key={l.id} className={l.stream === "stderr" ? "" : l.stream === "hook" ? "text-cyan-600 dark:text-cyan-400" : ""}>
                {formatLogContent(l.content)}
              </span>
            ))}
          </pre>
        )}
      </div>
    </div>
  );
}

/** Format a log content string: pretty-print JSON blocks, style dividers and metadata lines. */
function formatLogContent(content: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const lines = content.split("\n");
  let key = 0;
  let jsonBuffer: string[] = [];
  let braceDepth = 0;
  let bracketDepth = 0;

  function formatJsonAsText(obj: unknown, prefix = ""): string[] {
    const lines: string[] = [];
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        const label = k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        if (v && typeof v === "object" && !Array.isArray(v)) {
          lines.push(...formatJsonAsText(v, prefix ? `${prefix} > ${label}` : label));
        } else if (Array.isArray(v)) {
          lines.push(`${prefix ? `${prefix} > ` : ""}${label}:`);
          v.forEach((item, i) => lines.push(`  ${i + 1}. ${String(item)}`));
        } else {
          lines.push(`${prefix ? `${prefix} > ` : ""}${label}: ${String(v)}`);
        }
      }
    } else {
      lines.push(`${prefix ? `${prefix}: ` : ""}${String(obj)}`);
    }
    return lines;
  }

  function flushJson() {
    const raw = jsonBuffer.join("\n");
    jsonBuffer = [];
    braceDepth = 0;
    bracketDepth = 0;
    try {
      const parsed = JSON.parse(raw);
      const readable = formatJsonAsText(parsed);
      parts.push(
        <span key={key++} className="block my-1 pl-2 border-l-2 border-gray-400/40">
          {readable.join("\n")}
        </span>
      );
    } catch {
      // Not valid JSON after all — render lines as plain text
      for (const l of raw.split("\n")) {
        pushTextLine(l);
      }
    }
  }

  function pushTextLine(line: string) {
    if (parts.length > 0) parts.push("\n");
    const trimmed = line.trim();

    // Stage dividers: "--- Planning ---"
    if (/^-{2,}\s+.+\s+-{2,}$/.test(trimmed)) {
      parts.push(
        <span key={key++} className="block text-[11px] font-semibold text-purple-600 dark:text-purple-400 py-0.5">
          {line}
        </span>
      );
    // Timestamped dividers: "--- [2026-03-14 12:55:00] Claude run started ---"
    } else if (/^-{2,}\s+\[/.test(trimmed)) {
      parts.push(
        <span key={key++} className="block text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 py-0.5">
          {line}
        </span>
      );
    // Cost/duration line: "[Cost: $0.12, Duration: 3400ms]"
    } else if (/^\[Cost:/.test(trimmed)) {
      parts.push(
        <span key={key++} className="text-green-600 dark:text-green-400 font-medium">
          {line}
        </span>
      );
    // Line contains inline JSON — extract, pretty-print, and show prefix separately
    } else if (!trimmed.startsWith("{") && trimmed.includes("{")) {
      const jsonStart = line.indexOf("{");
      const prefix = line.slice(0, jsonStart);
      const jsonStr = line.slice(jsonStart);
      try {
        const parsed = JSON.parse(jsonStr);
        const readable = formatJsonAsText(parsed);
        parts.push(<span key={key++}>{prefix}</span>);
        parts.push(
          <span key={key++} className="block my-1 pl-2 border-l-2 border-gray-400/40">
            {readable.join("\n")}
          </span>
        );
      } catch {
        parts.push(<span key={key++}>{line}</span>);
      }
    } else {
      parts.push(<span key={key++}>{line}</span>);
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();

    // Start accumulating a JSON block when a line begins with { or [
    if (jsonBuffer.length === 0 && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
      jsonBuffer.push(line);
      for (const ch of trimmed) {
        if (ch === "{") braceDepth++;
        else if (ch === "}") braceDepth--;
        else if (ch === "[") bracketDepth++;
        else if (ch === "]") bracketDepth--;
      }
      if (braceDepth <= 0 && bracketDepth <= 0) {
        flushJson();
      }
      continue;
    }

    // Continue accumulating JSON
    if (jsonBuffer.length > 0) {
      jsonBuffer.push(line);
      for (const ch of trimmed) {
        if (ch === "{") braceDepth++;
        else if (ch === "}") braceDepth--;
        else if (ch === "[") bracketDepth++;
        else if (ch === "]") bracketDepth--;
      }
      if (braceDepth <= 0 && bracketDepth <= 0) {
        flushJson();
      }
      continue;
    }

    // Regular text line
    pushTextLine(line);
  }

  // Flush any remaining JSON buffer (incomplete block — render as text)
  if (jsonBuffer.length > 0) {
    for (const l of jsonBuffer) {
      pushTextLine(l);
    }
  }

  return parts;
}

function CollapsibleSection({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(!defaultOpen);

  return (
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
        <span className="ml-2 text-xs font-medium text-gray-500 dark:text-gray-400">{title}</span>
      </button>
      {!collapsed && (
        <div className="border-t border-gray-200 dark:border-gray-700">
          {children}
        </div>
      )}
    </div>
  );
}

function ClarificationSection({ questions, feedback, isBlocker }: { questions: string; feedback: string | null; isBlocker: boolean }) {
  if (isBlocker) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-lg px-4 py-3 space-y-2">
        <div className="flex items-center gap-2 text-red-700 dark:text-red-400 text-xs font-semibold">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
          </svg>
          Why it blocked
        </div>
        <pre className="text-xs text-red-800 dark:text-red-300 whitespace-pre-wrap font-mono overflow-x-auto">{questions}</pre>
        <div className="text-xs text-gray-500 dark:text-gray-400 pt-1 border-t border-red-200 dark:border-red-800/50">
          Click <strong>Restart</strong> to try again from the failed stage, or <strong>Reset</strong> to wipe and re-assess from scratch.
        </div>
      </div>
    );
  }

  // Parse Q&A pairs from feedback format: "Q: ...\nA: ..."
  const qaPairs: { q: string; a: string }[] = [];
  if (feedback) {
    const feedbackLines = feedback.split("\n");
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
  }

  const questionList = questions.split("\n").filter((q) => q.trim());
  const hasChat = qaPairs.length > 0;

  return (
    <div className="bg-gray-50 dark:bg-black/50 px-3 py-2  space-y-3">
      {hasChat ? (
        qaPairs.map((qa, i) => (
          <div key={i} className="space-y-2">
            <div className="flex justify-start">
              <div className="max-w-[85%] px-3 py-2 rounded-xl rounded-tl-sm bg-gray-100 dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300">
                <span className="block text-[10px] font-medium text-gray-400 dark:text-gray-500 mb-0.5">Claudomator</span>
                {qa.q}
              </div>
            </div>
            {qa.a && (
              <div className="flex justify-end">
                <div className="max-w-[85%] px-3 py-2 rounded-xl rounded-tr-sm bg-blue-50 dark:bg-blue-900/30 text-xs text-gray-600 dark:text-gray-300">
                  <span className="block text-[10px] font-medium text-blue-400 dark:text-blue-400 mb-0.5">You</span>
                  {qa.a}
                </div>
              </div>
            )}
          </div>
        ))
      ) : feedback ? (
        <div className="space-y-2">
          {questionList.map((q, i) => (
            <div key={i} className="flex justify-start">
              <div className="max-w-[85%] px-3 py-2 rounded-xl rounded-tl-sm bg-gray-100 dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300">
                <span className="block text-[10px] font-medium text-gray-400 dark:text-gray-500 mb-0.5">Claudomator</span>
                {q}
              </div>
            </div>
          ))}
          <div className="flex justify-end">
            <div className="max-w-[85%] px-3 py-2 rounded-xl rounded-tr-sm bg-blue-50 dark:bg-blue-900/30 text-xs text-gray-600 dark:text-gray-300">
              <span className="block text-[10px] font-medium text-blue-400 dark:text-blue-400 mb-0.5">You</span>
              {feedback}
            </div>
          </div>
        </div>
      ) : (
        questionList.map((q, i) => (
          <div key={i} className="flex justify-start">
            <div className="max-w-[85%] px-3 py-2 rounded-xl rounded-tl-sm bg-gray-100 dark:bg-gray-800 text-xs text-gray-600 dark:text-gray-300">
              <span className="block text-[10px] font-medium text-gray-400 dark:text-gray-500 mb-0.5">Claudomator</span>
              {q}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function ImplementDialog({ title, notice, onSubmit, onClose }: {
  title: string;
  notice?: string;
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
          {notice && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 text-sm text-amber-800 dark:text-amber-200">
              <span className="shrink-0 mt-0.5">&#9888;</span>
              <span>{notice}</span>
            </div>
          )}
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

function InstructDialog({ title, consequence, onSubmit, onClose, required = true }: {
  title: string;
  consequence: string;
  onSubmit: (instructions: string) => void;
  onClose: () => void;
  required?: boolean;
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
            What should Claude do?
          </label>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={required ? "Tell Claude what to focus on or correct..." : "Optional: tell Claude what to focus on or correct..."}
            rows={4}
            autoFocus
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-800 dark:text-gray-200 p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Claude will: <span className="font-medium text-gray-700 dark:text-gray-300">{consequence}</span>
          </p>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSubmit(instructions.trim())}
            disabled={required && !instructions.trim()}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors"
          >
            Run
          </button>
        </div>
      </div>
    </div>
  );
}

function AnswerQuestionsDialog({ ticket, onSubmit, onClose, disabled }: {
  ticket: Ticket;
  onSubmit: (feedback: string) => void;
  onClose: () => void;
  disabled: boolean;
}) {
  const questionList = (ticket.questions ?? "").split("\n").filter((q) => q.trim());
  const [currentStep, setCurrentStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => questionList.map(() => ""));

  const allQuestionsAnswered = answers.every((a) => a.trim());

  function handleSubmit() {
    onSubmit(questionList.map((q, i) => `Q: ${q}\nA: ${answers[i].trim()}`).join("\n\n"));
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
            Answer Questions &mdash; #{ticket.issue_number}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none">&times;</button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-5 overflow-y-auto flex-1">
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
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            {currentStep > 0 && (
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
            {currentStep < questionList.length - 1 ? (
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
                disabled={!allQuestionsAnswered || disabled}
                className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-50 rounded-lg text-sm font-medium text-white transition-colors"
              >
                {disabled ? "Submitting..." : "Submit"}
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
  const [loading, setLoading] = useState(true);
  const [targets, setTargets] = useState<{ repo: string; projectName: string; projectNumber: number }[]>([]);
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [maxConcurrentPipelines, setMaxConcurrentPipelines] = useState<number | null>(null);
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [scanning, setScanning] = useState(false);
  const [darkMode, setDarkMode] = useState(true);

  const [actionInProgress, setActionInProgress] = useState<{ id: number; action: string } | null>(null);
  const [feedbackDialogTicket, setFeedbackDialogTicket] = useState<Ticket | null>(null);
  const [implementDialogTicket, setImplementDialogTicket] = useState<{ id: number; title: string; action: "approve" | "retry"; notice?: string } | null>(null);
  const [instructDialogTicket, setInstructDialogTicket] = useState<{ ticket: Ticket; mode: "instruct" | "restart"; stage: string } | null>(null);
  const [maximizedTicketId, setMaximizedTicketId] = useState<number | null>(null);
  const [hiddenStates, setHiddenStates] = useState<Set<string>>(new Set(["dismissed", "archived", "unavailable"]));
  const [actionError, setActionError] = useState<{ id: number; message: string } | null>(null);
  const [githubHealth, setGithubHealth] = useState<{ authenticated: boolean; user: string | null; repos: Record<string, { accessible: boolean; error?: string }> } | null>(null);
  const [githubBannerDismissed, setGithubBannerDismissed] = useState(false);
  const [isolationHealth, setIsolationHealth] = useState<{ mode: string; healthy: boolean; warning?: string; helpUrl?: string } | null>(null);
  const [isolationBannerDismissed, setIsolationBannerDismissed] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);

  // Hydrate hidden states from localStorage after mount to avoid SSR mismatch
  useEffect(() => {
    const stored = localStorage.getItem("hiddenStates");
    if (stored) {
      setHiddenStates(new Set(JSON.parse(stored)));
    }
  }, []);
  const ticketOrderRef = useRef<number[]>([]);

  // Initialize dark mode from localStorage and sync to <html>
  useEffect(() => {
    const stored = localStorage.getItem("theme");
    const isDark = stored ? stored === "dark" : true;
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  // Auto-dismiss action error after 5s
  useEffect(() => {
    if (!actionError) return;
    const t = setTimeout(() => setActionError(null), 5000);
    return () => clearTimeout(t);
  }, [actionError]);

  function toggleStateFilter(state: string) {
    setHiddenStates((prev) => {
      const next = new Set(prev);
      if (next.has(state)) next.delete(state); else next.add(state);
      localStorage.setItem("hiddenStates", JSON.stringify([...next]));
      return next;
    });
  }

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
    setLoading(false);
  }, []);

  useEffect(() => {
    fetch("/api/config").then(res => res.ok ? res.json() : null).then(data => {
      if (data?.instanceId) setInstanceId(data.instanceId);
      if (data?.maxConcurrentPipelines) setMaxConcurrentPipelines(data.maxConcurrentPipelines);
      if (data?.targets) {
        setTargets(data.targets);
        // Restore selected repo from localStorage, or default to first target
        const stored = localStorage.getItem("selectedRepo");
        if (stored && data.targets.some((t: { repo: string }) => t.repo === stored)) {
          setSelectedRepo(stored);
        } else if (data.targets.length > 0) {
          setSelectedRepo(data.targets[0].repo);
        }
      }
      if (data?.github) {
        setGithubHealth(data.github);
      }
      if (data?.isolation) {
        setIsolationHealth(data.isolation);
      }
      setConfigLoaded(true);
      // Fetch tickets after config is loaded so project header renders first
      fetchData();
    });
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
    try {
      const res = await fetch("/api/scan", { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        console.error("Scan failed:", body?.error || res.status);
      }
    } catch (err) {
      console.error("Scan network error:", err);
    } finally {
      await fetchData();
      setScanning(false);
    }
  }

  const isAction = (id: number, action: string) =>
    actionInProgress?.id === id && actionInProgress.action === action;
  const isAnyAction = (id: number) => actionInProgress?.id === id;

  async function handleStart(id: number) {
    setActionInProgress({ id, action: "start" });
    try {
      const res = await fetch("/api/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Plan failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  function inferRetryStage(ticket: Ticket): "Assess" | "Plan" | "Implement" {
    if (ticket.pr_url || ticket.implementation_summary) return "Implement";
    if (ticket.plan_summary) return "Plan";
    return "Assess";
  }

  function openRestartStageDialog(ticket: Ticket, stage: string) {
    setInstructDialogTicket({ ticket, mode: "restart", stage });
  }

  function getTicketMenuItems(ticket: Ticket): MenuItem[] {
    const items: MenuItem[] = [];

    // Restart <Stage> — redo current stage with instructions
    if (ticket.state === "assessed") {
      items.push({ label: "Restart Assess", icon: menuIcons.restart, onClick: () => openRestartStageDialog(ticket, "Assess") });
    }
    if (ticket.state === "planned") {
      items.push({ label: "Restart Plan", icon: menuIcons.restart, onClick: () => openRestartStageDialog(ticket, "Plan") });
    }
    if (ticket.state === "implemented") {
      items.push({ label: "Restart Implement", icon: menuIcons.restart, onClick: () => openRestartStageDialog(ticket, "Implement") });
    }
    if (ticket.state === "blocked") {
      const stage = inferRetryStage(ticket);
      items.push({ label: `Restart ${stage}`, icon: menuIcons.restart, onClick: () => openRestartStageDialog(ticket, stage) });
    }

    // Reset (full wipe) — available on most non-active states
    if (["assessed", "needs_clarification", "planned", "blocked", "implemented", "ready", "queued", "archived"].includes(ticket.state)) {
      items.push({ label: "Reset", icon: menuIcons.restart, onClick: () => handleReset_ticket(ticket.id) });
    }

    // Dismiss available on all except dismissed and archived
    if (!["dismissed", "archived"].includes(ticket.state)) {
      items.push({ label: "Dismiss", icon: menuIcons.dismiss, onClick: () => handleDismiss(ticket.id) });
    }

    items.push({ label: "Refresh from GitHub", icon: menuIcons.sync, onClick: () => handleSync(ticket.id) });
    return items;
  }

  function renderTicketActions(ticket: Ticket) {
    const btnClass = "inline-flex items-center gap-1.5 px-3 py-1 rounded text-sm font-medium text-white transition-colors disabled:opacity-50";
    const icon = "w-3.5 h-3.5 shrink-0";

    const hasImplProgress = !!(ticket.pr_url || ticket.implementation_summary);

    return (
      <div className="flex items-center gap-2">
        {ticket.state === "ready" && (
          <button
            onClick={(e) => { e.stopPropagation(); handleClaim(ticket); }}
            disabled={isAnyAction(ticket.id)}
            className={`${btnClass} bg-cyan-600 hover:bg-cyan-700`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v1.5M3 21v-6m0 0 2.77-.693a9 9 0 0 1 6.208.682l.108.054a9 9 0 0 0 6.086.71l3.114-.732a48.524 48.524 0 0 1-.005-10.499l-3.11.732a9 9 0 0 1-6.085-.711l-.108-.054a9 9 0 0 0-6.208-.682L3 4.5M3 15V4.5" />
            </svg>
            {isAction(ticket.id, "claim") ? <><Spinner /> Claiming...</> : "Claim"}
          </button>
        )}
        {ticket.state === "unavailable" && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-sm font-medium text-gray-400">
            Taken
          </span>
        )}
        {ticket.state === "assessed" && (() => {
          const isOpenSpec = ticket.openspec_available === "true";
          const isComplex = ticket.complexity === "complex";
          const recommendOpenSpec = isOpenSpec && isComplex;
          const showPlan = isOpenSpec || isComplex;

          return (
            <>
              {showPlan && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isOpenSpec) {
                      if (!window.confirm("This repo doesn't have OpenSpec. Provision it into the worktree for planning? The commands won't be committed to the repo.")) return;
                    }
                    handleStart(ticket.id);
                  }}
                  disabled={isAnyAction(ticket.id)}
                  className={`${btnClass} ${recommendOpenSpec ? "bg-purple-600 hover:bg-purple-700 ring-2 ring-purple-400" : "bg-purple-500 hover:bg-purple-600"}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z" />
                  </svg>
                  {isAction(ticket.id, "start") ? <><Spinner /> Planning...</> : "Plan"}
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const notice = isOpenSpec
                    ? "OpenSpec is available but no plan has been created. Implementing directly will skip structured specification, verification, and archiving."
                    : undefined;
                  setImplementDialogTicket({ id: ticket.id, title: "Implement", action: "approve", notice });
                }}
                disabled={isAnyAction(ticket.id)}
                className={`${btnClass} ${!recommendOpenSpec ? "bg-green-600 hover:bg-green-700 ring-2 ring-green-400" : "bg-green-500 hover:bg-green-600"}`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
                </svg>
                Implement
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setInstructDialogTicket({ ticket, mode: "instruct", stage: "Assess" }); }}
                disabled={isAnyAction(ticket.id)}
                className={`${btnClass} bg-blue-600 hover:bg-blue-700`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
                </svg>
                Instruct
              </button>
            </>
          );
        })()}
        {ticket.state === "needs_clarification" && (
          <button
            onClick={(e) => { e.stopPropagation(); setFeedbackDialogTicket(ticket); }}
            disabled={isAnyAction(ticket.id)}
            className={`${btnClass} bg-blue-600 hover:bg-blue-700`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z" />
            </svg>
            {isAction(ticket.id, "reassess") ? <><Spinner /> Submitting...</> : "Answer Questions"}
          </button>
        )}
        {ticket.state === "planned" && (
          <>
            {ticket.pr_url && (
              <a
                href={ticket.pr_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={`${btnClass} bg-purple-600 hover:bg-purple-700`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                </svg>
                Review Plan
              </a>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); setImplementDialogTicket({ id: ticket.id, title: "Implement", action: "approve" }); }}
              disabled={isAnyAction(ticket.id)}
              className={`${btnClass} bg-green-600 hover:bg-green-700`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
              </svg>
              Implement
            </button>
          </>
        )}
        {ticket.state === "blocked" && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation();
                const stage = inferRetryStage(ticket);
                openRestartStageDialog(ticket, stage);
              }}
              disabled={isAnyAction(ticket.id)}
              className={`${btnClass} bg-red-600 hover:bg-red-700`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.992 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182M20.015 4.356v4.992" />
              </svg>
              {isAction(ticket.id, "retry")
                ? <><Spinner /> Restarting...</>
                : `Restart ${inferRetryStage(ticket)}`}
            </button>
            {hasImplProgress && (
              <button
                onClick={(e) => { e.stopPropagation(); setInstructDialogTicket({ ticket, mode: "instruct", stage: "Implement" }); }}
                disabled={isAnyAction(ticket.id)}
                className={`${btnClass} bg-blue-600 hover:bg-blue-700`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
                </svg>
                Instruct
              </button>
            )}
          </>
        )}
        {isActiveState(ticket.state, ticket.pid) && (
          <button
            onClick={(e) => { e.stopPropagation(); handleInterrupt(ticket.id); }}
            disabled={isAction(ticket.id, "interrupt")}
            className={`${btnClass} bg-orange-600 hover:bg-orange-700`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 7.5A2.25 2.25 0 0 1 7.5 5.25h9a2.25 2.25 0 0 1 2.25 2.25v9a2.25 2.25 0 0 1-2.25 2.25h-9a2.25 2.25 0 0 1-2.25-2.25v-9Z" />
            </svg>
            {isAction(ticket.id, "interrupt") ? <><Spinner /> Interrupting...</> : "Interrupt"}
          </button>
        )}
        {ticket.state === "implemented" && (
          <>
            {ticket.pr_url && (
              <a
                href={ticket.pr_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={`${btnClass} bg-emerald-600 hover:bg-emerald-700`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                </svg>
                Review PR
              </a>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); setInstructDialogTicket({ ticket, mode: "instruct", stage: "Implement" }); }}
              disabled={isAnyAction(ticket.id)}
              className={`${btnClass} bg-blue-600 hover:bg-blue-700`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
              </svg>
              Instruct
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleArchive(ticket.id); }}
              disabled={isAnyAction(ticket.id)}
              className={`${btnClass} bg-gray-500 hover:bg-gray-600`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={icon}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0-3-3m3 3 3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
              </svg>
              {isAction(ticket.id, "archive") ? <><Spinner /> Archiving...</> : "Archive"}
            </button>
          </>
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
    try {
      const res = await fetch("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, instructions: instructions || undefined }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Implement failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleInstructInPlace(id: number, instructions: string) {
    setInstructDialogTicket(null);
    setActionInProgress({ id, action: "instruct" });
    try {
      const res = await fetch("/api/instruct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, instructions }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Instruct failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleRestartStage(ticket: Ticket, stage: string, instructions: string) {
    setInstructDialogTicket(null);
    if (stage === "Assess") {
      await handleReassess(ticket.id, instructions);
    } else {
      await handleRetry(ticket.id, instructions);
    }
  }

  async function handleReassess(id: number, feedback?: string) {
    setActionInProgress({ id, action: "reassess" });
    setFeedbackDialogTicket(null);
    try {
      const res = await fetch("/api/reassess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, feedback: feedback?.trim() || undefined }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Reassess failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleRetry(id: number, instructions?: string) {
    setActionInProgress({ id, action: "retry" });
    setImplementDialogTicket(null);
    try {
      const res = await fetch("/api/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, instructions: instructions || undefined }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Retry failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleReset_ticket(id: number) {
    if (!confirm("Close the PR, delete the branch, and re-assess from scratch. Continue?")) return;
    setActionInProgress({ id, action: "restart" });
    try {
      const res = await fetch("/api/restart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Restart failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleInterrupt(id: number) {
    setActionInProgress({ id, action: "interrupt" });
    try {
      const res = await fetch("/api/interrupt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Interrupt failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleArchive(id: number) {
    if (!confirm("Mark this ticket as completed. Continue?")) return;
    setActionInProgress({ id, action: "archive" });
    try {
      const res = await fetch("/api/archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Archive failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleClaim(ticket: Ticket) {
    setActionInProgress({ id: ticket.id, action: "claim" });
    try {
      const res = await fetch("/api/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issue_number: ticket.issue_number, repo: ticket.repo }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setActionError({ id: ticket.id, message: data?.error || `Claim failed (${res.status})` });
      }
    } catch {
      setActionError({ id: ticket.id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleDismiss(id: number) {
    if (!confirm("Clean up the worktree and stop tracking this ticket. Continue?")) return;
    setActionInProgress({ id, action: "dismiss" });
    try {
      const res = await fetch("/api/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Dismiss failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  async function handleSync(id: number) {
    setActionInProgress({ id, action: "sync" });
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setActionError({ id, message: body?.error || `Sync failed (${res.status})` });
      }
    } catch {
      setActionError({ id, message: "Network error — server may be down" });
    } finally {
      await fetchData();
      setActionInProgress(null);
    }
  }

  return (
    <main className="p-8 max-w-[1920px] mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold">GitHub Claudomator</h1>
          <div className="flex items-center gap-3">
            <p className="text-sm text-gray-400 dark:text-gray-500">
              From issue to PR while you sip coffee
            </p>
            {(() => {
              const activeStates = ["assessing", "planning", "implementing"];
              const nonTerminalStates = [...activeStates, "ready", "queued", "assessed", "needs_clarification", "planned", "approved", "blocked"];
              const runningTickets = tickets.filter((t) => t.pid != null && t.pid > 0);
              const idleTickets = tickets.filter((t) => (t.pid == null || t.pid === 0) && nonTerminalStates.includes(t.state));
              return (
                <Popover.Root>
                  <Popover.Trigger asChild>
                    <button className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer">
                      <span className={runningTickets.length > 0 ? "text-green-700 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}>
                        {runningTickets.length > 0 && <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse mr-1 align-middle" />}
                        claude: {runningTickets.length}/{maxConcurrentPipelines ?? "?"} running
                      </span>
                      {idleTickets.length > 0 && (
                        <>
                          <span className="text-gray-300 dark:text-gray-600 mx-1">·</span>
                          <span className="text-gray-500 dark:text-gray-400">
                            {idleTickets.length} idle
                          </span>
                        </>
                      )}
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      side="bottom"
                      sideOffset={6}
                      align="start"
                      className="z-50 min-w-[20rem] max-w-md rounded-lg border border-gray-200 bg-white shadow-xl dark:border-gray-600 dark:bg-gray-800 py-1 text-sm"
                    >
                      {runningTickets.length > 0 && (
                        <div className="px-3 pt-2 pb-1">
                          <div className="font-semibold text-green-700 dark:text-green-400 text-xs mb-1">Running</div>
                          {runningTickets.map((t) => (
                            <button
                              key={t.id}
                              onClick={() => { setSelectedRepo(t.repo); localStorage.setItem("selectedRepo", t.repo); setSelectedTicket(t); }}
                              className="flex items-center gap-2 w-full px-2 py-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-left"
                            >
                              <span className="text-gray-400 font-mono text-xs">#{t.issue_number}</span>
                              <span className="text-gray-700 dark:text-gray-300 truncate">{t.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {idleTickets.length > 0 && (
                        <div className="px-3 pt-2 pb-1">
                          <div className="font-semibold text-gray-500 dark:text-gray-400 text-xs mb-1">Idle</div>
                          {idleTickets.map((t) => (
                            <button
                              key={t.id}
                              onClick={() => { setSelectedRepo(t.repo); localStorage.setItem("selectedRepo", t.repo); setSelectedTicket(t); }}
                              className="flex items-center gap-2 w-full px-2 py-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-left"
                            >
                              <span className="text-gray-400 font-mono text-xs">#{t.issue_number}</span>
                              <span className="text-gray-700 dark:text-gray-300 truncate">{t.title}</span>
                              <span className="text-gray-400 text-xs ml-auto shrink-0">{STATE_BADGES[t.state]?.label ?? t.state}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              );
            })()}
            {githubHealth && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${githubHealth.authenticated ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400" : "bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400"}`} title={githubHealth.authenticated ? `Authenticated as ${githubHealth.user}` : "GitHub not authenticated"}>
                {githubHealth.authenticated ? (
                  <>github: {githubHealth.user}</>
                ) : (
                  <>github: not connected</>
                )}
              </span>
            )}
            {isolationHealth && (
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${isolationHealth.healthy ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400" : "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-400"}`} title={isolationHealth.warning || `Isolation: ${isolationHealth.mode}`}>
                isolation: {isolationHealth.mode}{!isolationHealth.healthy && " (unhealthy)"}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleScan}
            disabled={scanning}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors"
            title="Sync issues from GitHub"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={`w-6 h-6 text-white${scanning ? " animate-spin" : ""}`}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.992 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182M20.015 4.356v4.992" />
            </svg>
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
          <TicketMenu size="md" align="right" items={[
            { label: "Reset All", icon: <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 shrink-0 text-red-500"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" /></svg>, onClick: handleReset },
          ]} />
        </div>
      </div>

      {githubHealth && !githubBannerDismissed && (!githubHealth.authenticated || Object.values(githubHealth.repos).some(r => !r.accessible)) && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
          <div className="space-y-1">
            {!githubHealth.authenticated && (
              <p>GitHub authentication failed. Run <code className="rounded bg-amber-100 px-1 dark:bg-amber-800">gh auth login</code> to fix.</p>
            )}
            {Object.entries(githubHealth.repos)
              .filter(([, r]) => !r.accessible)
              .map(([repo, r]) => (
                <p key={repo}>Cannot access {repo}: {r.error}</p>
              ))}
          </div>
          <button
            onClick={() => setGithubBannerDismissed(true)}
            className="ml-4 shrink-0 text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {isolationHealth && !isolationBannerDismissed && !isolationHealth.healthy && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
          <div className="space-y-1">
            <p>Isolation mode: <code className="rounded bg-amber-100 px-1 dark:bg-amber-800">{isolationHealth.mode}</code> — {isolationHealth.warning}{isolationHealth.helpUrl && (<> — <a href={isolationHealth.helpUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-amber-900 dark:hover:text-amber-100">Setup guide</a></>)}</p>
          </div>
          <button
            onClick={() => setIsolationBannerDismissed(true)}
            className="ml-4 shrink-0 text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      <div className={`grid gap-8 ${selectedTicket ? "grid-cols-3" : "grid-cols-1"}`}>
        {/* Maximized ticket */}
        {maximizedTicketId && (() => {
          const ticket = tickets.find((t) => t.id === maximizedTicketId);
          if (!ticket) return null;
          return (
            <div className={`p-6 rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 space-y-4 ${selectedTicket ? "col-span-2" : ""}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 cursor-pointer" onClick={() => setSelectedTicket(selectedTicket?.id === ticket.id ? null : ticket)}>
                  <a
                    href={`https://github.com/${ticket.repo}/issues/${ticket.issue_number}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-gray-400 hover:text-blue-400 font-mono text-sm"
                    onClick={(e) => e.stopPropagation()}
                  >
                    #{ticket.issue_number}
                  </a>
                  <span className="font-medium text-lg hover:text-blue-500 dark:hover:text-blue-400 transition-colors">{ticket.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  {isAnyAction(ticket.id) && !isActiveState(ticket.state, ticket.pid) && <Spinner className="w-3 h-3 text-gray-400" />}
                  <span
                    className={`px-2 py-1 rounded text-xs font-medium text-white ${
                      STATE_BADGES[ticket.state]?.color ?? "bg-gray-600"
                    }`}
                  >
                    {STATE_BADGES[ticket.state]?.label ?? ticket.state}
                  </span>
                  <TicketMenu items={getTicketMenuItems(ticket)} align="right" />
                  <button
                    onClick={() => setMaximizedTicketId(null)}
                    className="text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
                    title="Minimize"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9 3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5 5.25 5.25" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Inline actions + status line */}
              {ticket.state !== "archived" && ticket.state !== "dismissed" && (
                <div className="flex items-center justify-between">
                  {renderTicketActions(ticket)}
                  {(() => {
                    const status = getTicketStatusLine(ticket);
                    return status ? (
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {status}
                      </span>
                    ) : null;
                  })()}
                </div>
              )}

              {/* Error toast */}
              {actionError?.id === ticket.id && (
                <div className="px-2 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-xs rounded flex items-center justify-between">
                  <span>{actionError.message}</span>
                  <button onClick={() => setActionError(null)} className="ml-2 font-bold">&times;</button>
                </div>
              )}

              {/* Inline log panel */}
              {ticket.state !== "archived" && ticket.state !== "dismissed" && (
                <TicketLogPanel ticketId={ticket.id} state={ticket.state} pid={ticket.pid} variant="terminal" defaultOpen height="h-[calc(100vh-20rem)]" />
              )}
            </div>
          );
        })()}

        {/* Ticket List */}
        {!maximizedTicketId && <div className={selectedTicket ? "col-span-2" : ""}>
          {!configLoaded ? (
            <div className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <Spinner /> Loading...
            </div>
          ) : (<>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              Project:{" "}
              {targets.length <= 1 ? (
                (() => {
                  const t = targets[0];
                  return t ? (
                    <a href={`https://github.com/orgs/${t.repo.split("/")[0]}/projects/${t.projectNumber}`} target="_blank" rel="noopener noreferrer" className="text-gray-500 dark:text-gray-400 hover:underline">
                      {t.projectName}
                    </a>
                  ) : "Tickets";
                })()
              ) : (
                <select
                  value={selectedRepo ?? ""}
                  onChange={(e) => {
                    setSelectedRepo(e.target.value);
                    localStorage.setItem("selectedRepo", e.target.value);
                  }}
                  className="bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg px-2 py-1 text-sm font-medium border-none outline-none cursor-pointer"
                >
                  {targets.map((t) => (
                    <option key={t.repo} value={t.repo}>{t.projectName}</option>
                  ))}
                </select>
              )}
              {(() => {
                const t = targets.find((t) => t.repo === selectedRepo);
                return t ? (
                  <a href={`https://github.com/orgs/${t.repo.split("/")[0]}/projects/${t.projectNumber}`} target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-blue-400 transition-colors" title="Open project board">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                    </svg>
                  </a>
                ) : null;
              })()}
            </h2>
            <Popover.Root>
              <Popover.Trigger asChild>
                <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 rounded-lg transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3.5 h-3.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3c2.755 0 5.455.232 8.083.678.533.09.917.556.917 1.096v1.044a2.25 2.25 0 0 1-.659 1.591l-5.432 5.432a2.25 2.25 0 0 0-.659 1.591v2.927a2.25 2.25 0 0 1-1.244 2.013L9.75 21v-6.568a2.25 2.25 0 0 0-.659-1.591L3.659 7.409A2.25 2.25 0 0 1 3 5.818V4.774c0-.54.384-1.006.917-1.096A48.32 48.32 0 0 1 12 3Z" />
                  </svg>
                  Filter
                  {hiddenStates.size > 0 && (
                    <span className="bg-gray-400 dark:bg-gray-500 text-white rounded-full px-1.5 py-0.5 text-[10px] leading-none">
                      {Object.keys(STATE_BADGES).length - hiddenStates.size}/{Object.keys(STATE_BADGES).length}
                    </span>
                  )}
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-52 rounded-lg border border-gray-200 bg-white shadow-xl dark:border-gray-600 dark:bg-gray-800 py-1"
                >
                  {Object.entries(STATE_BADGES).map(([state, badge]) => (
                    <button
                      key={state}
                      onClick={() => toggleStateFilter(state)}
                      className="flex items-center gap-2 w-full px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${badge.color} ${hiddenStates.has(state) ? "opacity-25" : ""}`} />
                      <span className={hiddenStates.has(state) ? "opacity-50" : ""}>{badge.label}</span>
                      {!hiddenStates.has(state) && (
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5 ml-auto text-green-500">
                          <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                        </svg>
                      )}
                    </button>
                  ))}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 text-gray-400 dark:text-gray-500">
              <Spinner /> Loading tickets...
            </div>
          ) : tickets.length === 0 ? (
            <p className="text-gray-400 dark:text-gray-500">No tickets yet. Click the refresh button to import issues from GitHub.</p>
          ) : (
            <div className="space-y-2">
              {(() => {
                const filtered = tickets.filter((t) => !hiddenStates.has(t.state) && (!selectedRepo || t.repo === selectedRepo));
                if (filtered.length === 0) return <p className="text-gray-400 dark:text-gray-500">Nothing to assess or implement!</p>;
                const sorted = sortTickets(filtered, ticketOrderRef.current);
                ticketOrderRef.current = sorted.map((t) => t.id);
                return sorted.map((ticket) => (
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
                      {ticket.state === "assessed" && (() => {
                        const recommendOpenSpec = ticket.openspec_available === "true" && ticket.complexity === "complex";
                        const flowLabel = recommendOpenSpec ? "OpenSpec" : "Direct";
                        const flowColor = recommendOpenSpec
                          ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400"
                          : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
                        return (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${flowColor}`}>
                            {flowLabel === "Direct" ? "\u26A1" : "\uD83D\uDCCB"} {flowLabel}
                            {ticket.complexity && <span className="opacity-60"> · {ticket.complexity === "simple" ? "Simple" : "Complex"}</span>}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-2">
                      {isAnyAction(ticket.id) && !isActiveState(ticket.state, ticket.pid) && <Spinner className="w-3 h-3 text-gray-400" />}
                      <span
                        className={`px-2 py-1 rounded text-xs font-medium text-white ${
                          STATE_BADGES[ticket.state]?.color ?? "bg-gray-600"
                        }`}
                      >
                        {STATE_BADGES[ticket.state]?.label ?? ticket.state}
                      </span>
                      <TicketMenu items={getTicketMenuItems(ticket)} align="right" />
                      <button
                        onClick={(e) => { e.stopPropagation(); setMaximizedTicketId(ticket.id); }}
                        className="text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
                        title="Maximize"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Status guidance */}
                  {(() => {
                    const status = getTicketStatusLine(ticket);
                    return status ? (
                      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{status}</p>
                    ) : null;
                  })()}

                  {/* Inline actions */}
                  {ticket.state !== "archived" && ticket.state !== "dismissed" && (
                    <div className="mt-3 flex items-center justify-between">
                      {renderTicketActions(ticket)}
                    </div>
                  )}

                  {/* Error toast */}
                  {actionError?.id === ticket.id && (
                    <div className="mt-1 px-2 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-xs rounded flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                      <span>{actionError.message}</span>
                      <button onClick={() => setActionError(null)} className="ml-2 font-bold">&times;</button>
                    </div>
                  )}

                  {/* Inline log panel */}
                  {ticket.state !== "archived" && ticket.state !== "dismissed" && (
                    <TicketLogPanel ticketId={ticket.id} state={ticket.state} pid={ticket.pid} variant="terminal" />
                  )}
                </div>
              ));
              })()}
            </div>
          )}
          </>)}
        </div>}

        {/* Right sidebar */}
        {selectedTicket && (
        <div className="space-y-8">
          {/* Detail Panel */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">
                  Issue:{" "}
                  <a
                    href={`https://github.com/${selectedTicket.repo}/issues/${selectedTicket.issue_number}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-gray-500 dark:text-gray-400 hover:underline"
                  >
                    #{selectedTicket.issue_number}
                  </a>
                </h2>
                <div className="flex items-center gap-2">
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
                  <TicketMenu items={getTicketMenuItems(selectedTicket)} align="right" />
                  <button
                    onClick={() => setSelectedTicket(null)}
                    className="text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none transition-colors"
                  >
                    &times;
                  </button>
                </div>
              </div>
              <div className="p-4 rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 space-y-4">

                <div className="font-medium">{selectedTicket.title}</div>

                {selectedTicket.pr_url && (
                  <div className="flex items-center gap-2 text-xs bg-gray-50 dark:bg-black/50 p-3 rounded border border-gray-200 dark:border-gray-700">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-medium text-white ${selectedTicket.implementation_summary ? "bg-emerald-600" : "bg-purple-600"}`}>
                      {selectedTicket.state === "implemented" || selectedTicket.state === "archived" ? "Implemented" : "Planned"}
                    </span>
                    <a
                      href={selectedTicket.pr_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-gray-500 dark:text-gray-400 hover:underline"
                    >
                      {selectedTicket.pr_url.replace(/^https?:\/\/github\.com\//, "")}
                    </a>
                  </div>
                )}

                {selectedTicket.description && (
                  <CollapsibleSection title="Description" defaultOpen>
                    <div className="text-xs text-gray-700 dark:text-gray-300 bg-gray-50/50 dark:bg-black/30 px-3 py-2 prose prose-xs prose-p:my-1 prose-headings:my-1.5 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 dark:prose-invert max-w-none">
                      <ReactMarkdown components={mdComponents}>{selectedTicket.description}</ReactMarkdown>
                    </div>
                  </CollapsibleSection>
                )}

                {selectedTicket.assessment_summary?.trim() && (
                  <CollapsibleSection title="Assessment Summary">
                    <div className="text-xs text-gray-700 dark:text-gray-300 bg-gray-50/50 dark:bg-black/30 px-3 py-2 prose prose-xs prose-p:my-1 prose-headings:my-1.5 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 dark:prose-invert max-w-none">
                      <ReactMarkdown components={mdComponents}>{selectedTicket.assessment_summary}</ReactMarkdown>
                    </div>
                  </CollapsibleSection>
                )}

                {selectedTicket.plan_summary?.trim() && (
                  <CollapsibleSection title="Plan Summary">
                    <div className="text-xs text-gray-700 dark:text-gray-300 bg-gray-50/50 dark:bg-black/30 px-3 py-2 prose prose-xs prose-p:my-1 prose-headings:my-1.5 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 dark:prose-invert max-w-none">
                      <ReactMarkdown components={mdComponents}>{selectedTicket.plan_summary}</ReactMarkdown>
                    </div>
                  </CollapsibleSection>
                )}

                {selectedTicket.implementation_summary?.trim() && (
                  <CollapsibleSection title="Implementation Summary">
                    <div className="text-xs text-gray-700 dark:text-gray-300 bg-gray-50/50 dark:bg-black/30 px-3 py-2 prose prose-xs prose-p:my-1 prose-headings:my-1.5 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 dark:prose-invert max-w-none">
                      <ReactMarkdown components={mdComponents}>{selectedTicket.implementation_summary}</ReactMarkdown>
                    </div>
                  </CollapsibleSection>
                )}

                {selectedTicket.questions && (selectedTicket.state === "needs_clarification" || selectedTicket.state === "blocked" || selectedTicket.feedback || selectedTicket.state === "implemented" || selectedTicket.state === "archived") && (
                  <CollapsibleSection title={selectedTicket.state === "blocked" ? "Blocker" : selectedTicket.feedback ? "Questions & Feedback" : "Questions"} defaultOpen={selectedTicket.state === "blocked"}>
                    <ClarificationSection
                      questions={selectedTicket.questions}
                      feedback={selectedTicket.feedback}
                      isBlocker={selectedTicket.state === "blocked"}
                    />
                  </CollapsibleSection>
                )}

                <TicketLogPanel ticketId={selectedTicket.id} state={selectedTicket.state} pid={selectedTicket.pid} />

                <div className="text-[10px] text-gray-400 dark:text-gray-500 flex items-center gap-3">
                  <span>Created: {new Date(selectedTicket.created_at).toLocaleString()}</span>
                  <span>&middot;</span>
                  <span>Updated: {new Date(selectedTicket.updated_at).toLocaleString()}</span>
                </div>

              </div>
            </div>

        </div>
        )}
      </div>
      {/* Answer Questions dialog */}
      {feedbackDialogTicket && (
        <AnswerQuestionsDialog
          ticket={feedbackDialogTicket}
          onSubmit={(feedback) => handleReassess(feedbackDialogTicket.id, feedback)}
          onClose={() => setFeedbackDialogTicket(null)}
          disabled={isAnyAction(feedbackDialogTicket.id)}
        />
      )}
      {/* Instruct / Restart Stage dialog */}
      {instructDialogTicket && (() => {
        const { ticket, mode, stage } = instructDialogTicket;
        const isInPlace = mode === "instruct";
        const title = isInPlace
          ? `Instruct Claude \u2014 #${ticket.issue_number}`
          : `Restart ${stage} \u2014 #${ticket.issue_number}`;
        const consequence = isInPlace
          ? (stage === "Assess" ? "re-assess the ticket with your feedback" : "run this instruction on the current worktree (PR)")
          : `discard current work and re-${stage.toLowerCase()} from scratch`;
        return (
          <InstructDialog
            title={title}
            consequence={consequence}
            required={isInPlace}
            onSubmit={(instructions) => {
              if (isInPlace) {
                if (stage === "Assess") {
                  handleReassess(ticket.id, instructions);
                  setInstructDialogTicket(null);
                } else {
                  handleInstructInPlace(ticket.id, instructions);
                }
              } else {
                handleRestartStage(ticket, stage, instructions);
              }
            }}
            onClose={() => setInstructDialogTicket(null)}
          />
        );
      })()}
      {/* Implement instructions dialog */}
      {implementDialogTicket && (
        <ImplementDialog
          title={implementDialogTicket.title}
          notice={implementDialogTicket.notice}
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
