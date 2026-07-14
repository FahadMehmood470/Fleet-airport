import {
  getLeadtrackerIntegrationChecks,
  leadtrackerIntegrationReady,
} from "@/lib/integrations/leadtracker/integration-config";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorize(request: Request): boolean | "missing" {
  const secret = process.env.LEADTRACKER_INTEGRATION_SECRET?.trim();
  if (!secret) return "missing";
  const auth = request.headers.get("authorization")?.trim();
  if (auth === `Bearer ${secret}`) return true;
  return request.headers.get("x-leadtracker-secret")?.trim() === secret;
}

export async function GET(request: Request) {
  const auth = authorize(request);
  if (auth !== true) {
    return Response.json(
      { ok: false, error: "unauthorized", service: "leadtracker-integration" },
      { status: 401 },
    );
  }

  const checks = getLeadtrackerIntegrationChecks();
  const ready = leadtrackerIntegrationReady(checks);

  let database: "ok" | "error" = "ok";
  let databaseError: string | undefined;

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from("integration_bookings").select("id").limit(1);
    database = error ? "error" : "ok";
    if (error) databaseError = error.message;
  } catch (e) {
    database = "error";
    databaseError = e instanceof Error ? e.message : "Service client unavailable";
  }

  const ok = ready && database === "ok";

  return Response.json(
    {
      ok,
      service: "leadtracker-integration",
      ready,
      checks,
      database,
      databaseError,
      authenticated: true,
      timestamp: new Date().toISOString(),
    },
    { status: ok ? 200 : 503 },
  );
}
