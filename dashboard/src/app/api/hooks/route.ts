import { NextRequest, NextResponse } from "next/server";
import { getTicketByIssueNumber, appendTicketLog } from "@/lib/db";

const WORKTREE_PATTERN = /\/work\/worktrees\/issue-(\d+)-/;

function formatToolEvent(toolName: string, toolInput: Record<string, unknown>): string {
  switch (toolName) {
    case "Edit":
    case "Write":
      return `${toolName}(${toolInput.file_path ?? "unknown file"})`;
    case "Read":
      return `${toolName}(${toolInput.file_path ?? "unknown file"})`;
    case "Bash":
      return `${toolName}(${toolInput.command ?? "unknown command"})`;
    case "Glob":
      return `${toolName}(${toolInput.pattern ?? "unknown pattern"})`;
    case "Grep":
      return `${toolName}(${toolInput.pattern ?? "unknown pattern"})`;
    case "Agent":
      return `${toolName}(${toolInput.description ?? toolInput.prompt ?? "..."})`;
    default:
      return `${toolName}`;
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { tool_name, tool_input, cwd } = body;

  if (!tool_name) {
    return NextResponse.json({ ok: true });
  }

  // Resolve issue number: worktree path pattern, or explicit query param (for assessments)
  let issueNumber: number | null = null;
  const match = cwd ? WORKTREE_PATTERN.exec(cwd) : null;
  if (match) {
    issueNumber = parseInt(match[1], 10);
  } else {
    const issueParam = req.nextUrl.searchParams.get("issue");
    if (issueParam) {
      issueNumber = parseInt(issueParam, 10);
    }
  }

  if (!issueNumber) {
    return NextResponse.json({ ok: true });
  }

  const ticket = getTicketByIssueNumber(issueNumber);

  if (!ticket) {
    return NextResponse.json({ ok: true });
  }

  const summary = formatToolEvent(tool_name, tool_input ?? {});
  appendTicketLog(ticket.id, "hook", summary + "\n");

  return NextResponse.json({ ok: true });
}
