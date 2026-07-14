import { syncAllActiveFlights } from "@/lib/flights/sync-active-flights";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorize(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  if (auth === `Bearer ${secret}`) return true;
  const header = request.headers.get("x-cron-secret");
  return header === secret;
}

/** Vercel Cron / external scheduler — syncs active journey flights from Aviationstack. */
export async function GET(request: Request) {
  if (!authorize(request)) {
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
