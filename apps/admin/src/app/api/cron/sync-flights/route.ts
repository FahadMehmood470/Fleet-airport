import { syncAllActiveFlights } from "@/lib/flights/sync-active-flights";
import { authorizeSharedSecret } from "@/lib/security/shared-secret";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Vercel Cron / external scheduler — syncs active journey flights from Aviationstack. */
export async function GET(request: Request) {
  const auth = authorizeSharedSecret(request, process.env.CRON_SECRET, "x-cron-secret");
  if (auth !== true) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const key = process.env.AVIATIONSTACK_ACCESS_KEY?.trim();
  if (!key) {
    return Response.json(
      { error: "Missing AVIATIONSTACK_ACCESS_KEY" },
      { status: 500 },
    );
  }

  try {
    const supabase = createServiceClient();
    const result = await syncAllActiveFlights(supabase, key, {
      adjustLeg1Pickup: true,
    });
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Sync failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
