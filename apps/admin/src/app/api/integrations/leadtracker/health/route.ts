import {
  getLeadtrackerIntegrationChecks,
  leadtrackerIntegrationReady,
} from "@/lib/integrations/leadtracker/integration-config";
import { authorizeSharedSecret } from "@/lib/security/shared-secret";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = authorizeSharedSecret(
    request,
    process.env.LEADTRACKER_INTEGRATION_SECRET,
    "x-leadtracker-secret",
  );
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
