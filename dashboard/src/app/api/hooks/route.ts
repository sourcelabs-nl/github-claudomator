import { NextRequest, NextResponse } from "next/server";
import { getDb, appendTicketLog } from "@/lib/db";

const WORKTREE_PATTERN = /\/work\/worktrees\/issue-(\d+)-/;

function formatToolEvent(toolName: string, toolInput: Record<string, unknown>): string {
  switch (toolName) {
    case "Edit":
    case "Write":
      return `Edited ${toolInput.file_path ?? "unknown file"}`;
    case "Read":
      return `Read ${toolInput.file_path ?? "unknown file"}`;
    case "Bash":
      return `Ran: ${toolInput.command ?? "unknown command"}`;
    case "Glob":
      return `Searched: ${toolInput.pattern ?? "unknown pattern"}`;
    case "Grep":
      return `Grep: ${toolInput.pattern ?? "unknown pattern"}`;
    default:
      return `${toolName}`;
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { tool_name, tool_input, cwd } = body;

  if (!cwd || !tool_name) {
    return NextResponse.json({ ok: true });
  }

  const match = WORKTREE_PATTERN.exec(cwd);
  if (!match) {
    return NextResponse.json({ ok: true });
  }

  const issueNumber = parseInt(match[1], 10);

  const db = getDb();
  const ticket = db
    .prepare("SELECT id FROM tickets WHERE issue_number = ?")
    .get(issueNumber) as { id: number } | undefined;

  if (!ticket) {
    return NextResponse.json({ ok: true });
  }

  const summary = formatToolEvent(tool_name, tool_input ?? {});
  appendTicketLog(ticket.id, "hook", summary + "\n");

  return NextResponse.json({ ok: true });
}
