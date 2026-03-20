import { NextResponse } from "next/server";

export async function POST(req: Request) {
  if (process.env.TEST_MODE !== "true") {
    return NextResponse.json({ error: "Not available outside test mode" }, { status: 404 });
  }

  const { setFixtureOverride, clearFixtureOverrides } = require("@/lib/mock-runner");
  const body = await req.json();

  if (body.clear) {
    clearFixtureOverrides();
    return NextResponse.json({ ok: true, action: "cleared" });
  }

  const { scriptName, fixture } = body;
  if (!scriptName || !fixture) {
    return NextResponse.json({ error: "scriptName and fixture required" }, { status: 400 });
  }

  setFixtureOverride(scriptName, fixture);
  return NextResponse.json({ ok: true, scriptName, fixture });
}
