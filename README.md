# Fleet Airport

Private airport transfer platform for UK and Saudi Arabia. Staff create multi-leg journeys in the admin app; **customers** and **drivers** use the Expo mobile apps.

## Supabase project

| | |
|---|---|
| **Name** | fleet-airport |
| **Region** | ap-southeast-2 |
| **URL** | https://traybgperdtzvthjaolc.supabase.co |
| **Dashboard** | https://supabase.com/dashboard/project/traybgperdtzvthjaolc |

## Repo structure

```
fleet-airport/
├── apps/admin/          # Next.js dispatch dashboard
├── apps/customer/       # Expo — traveler app
├── apps/driver/         # Expo — driver app
├── packages/shared/     # Types, labels, geo helpers
├── packages/mobile/     # Supabase client (AsyncStorage session)
└── supabase/migrations/ # Schema reference (also applied on the hosted project)
```

## First-time setup

See also **[docs/SETUP-MAPS-UI.md](docs/SETUP-MAPS-UI.md)** for Google Maps keys, SweetAlert UI checks, and speed tips.

### 1. Install dependencies

```bash
cd fleet-airport
npm install
```

### 2. Admin app

Copy `apps/admin/.env.local.example` → `apps/admin/.env.local` with your Supabase URL + anon key.

For maps / geocoding / road ETA also set:

```
GOOGLE_MAPS_DIRECTIONS_KEY=<server key — Directions + Geocoding APIs>
NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY=<optional browser key — Maps JavaScript API>
SUPABASE_SERVICE_ROLE_KEY=<service_role secret>
```

### 3. Mobile apps — environment

In **each** of `apps/customer` and `apps/driver`, create a `.env` file (see `.env.example` in those folders):

```
EXPO_PUBLIC_SUPABASE_URL=https://traybgperdtzvthjaolc.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your anon or publishable key>
EXPO_PUBLIC_ADMIN_API_URL=http://<your-lan-ip>:3000
EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY=<optional Android Maps SDK key>
```

**Customer app only (optional, for Android MapView):**

```
EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY=<Google Maps SDK for Android key>
```

iOS uses Apple Maps via `react-native-maps` and does not need this key.

Use the **same** Supabase project keys as the admin app. On a physical phone, `EXPO_PUBLIC_ADMIN_API_URL` must be your PC’s LAN IP (not `localhost`).

### 4. Users & roles

Roles: **Super admin**, **Admin**, **Accountant** (admin portal), **Driver** (driver app), **Customer** (traveler app).

**User management** (admin portal → **Users**, Super admin & Admin only): create and delete users with email, password, and role. Requires `SUPABASE_SERVICE_ROLE_KEY` in `apps/admin/.env.local`.

To promote an existing admin to super admin (one-time, SQL editor):

```sql
UPDATE public.profiles SET role = 'super_admin' WHERE email = 'you@company.com';
```

Manual SQL (if not using the Users page):

**Admin / staff**

```sql
INSERT INTO public.profiles (id, role, full_name, email)
VALUES ('<auth-user-uuid>', 'admin', 'Your Name', 'you@company.com');
-- or: super_admin, accountant
```

**Customer (traveler app)**

```sql
INSERT INTO public.profiles (id, role, full_name, email)
VALUES ('<auth-user-uuid>', 'customer', 'Test Customer', 'customer@example.com');
```

**Driver (driver app)**

```sql
INSERT INTO public.profiles (id, role, full_name, email)
VALUES ('<auth-user-uuid>', 'driver', 'Test Driver', 'driver@example.com');

INSERT INTO public.driver_profiles (id, home_country)
VALUES ('<same-uuid>', 'GB');
```

### 5. Run apps

```bash
# Admin (browser)
npm run admin

# Customer phone app
npm run customer

# Driver phone app (use a second terminal / device)
npm run driver
```

With Expo, scan the QR code in the terminal or press `i` / `a` for simulator.

**Admin unit tests** (Vitest — URL helpers etc.):

```bash
npm run test
```

---

## Phase 1 — Admin

- Create journeys with **three legs** + flight row
- List journeys and open detail
- **Manually assign** driver + vehicle per leg
- Manage fleet vehicles (UK / SA)
- Set **pickup/dropoff lat/lng** on each leg in the journey detail page (manual entry or **Geocode from addresses**). Requires `GOOGLE_MAPS_DIRECTIONS_KEY` for geocoding. Without coordinates, the customer app falls back to device geocoding.

## Phase 2 — Mobile core

### Customer app

- Sign in (**customer** role only)
- List **my journeys**
- Journey detail: flight summary, legs, **assigned driver & vehicle**
- **Request a change or extra trip** → `customer_requests`

### Driver app

- Sign in (**driver** role only)
- List **assigned legs**
- **Status progression** via RPC `driver_update_leg_status`

### Database (hosted)

- RLS for customers on assignments, driver profiles, vehicles, and stricter `customer_requests` inserts
- `driver_update_leg_status` for safe status updates

## Phase 3 — Live location & map (this release)

### Data model

- Table **`driver_positions`**: one row per driver (`user_id` PK) with `lat`, `lng`, optional `accuracy_meters`, **`leg_id`**, `updated_at`
- **Supabase Realtime** on `driver_positions` so the customer app updates without polling

### Driver app

- While a leg is **`en_route_to_pickup`** or **`passenger_on_board`**, foreground GPS is streamed to `driver_positions` (throttled)
- When a leg is **completed** or **cancelled**, the driver row is **deleted** so sharing stops
- Leg detail shows a **map** (pickup / dropoff / you), optional road ETA, and **Open in Google/Apple Maps**

### Customer app

- On a leg with a driver and status in *driver assigned → on board*, **“Live map & ETA”** opens **`TrackDriver`**
- Map shows **driver**, **pickup**, and **dropoff**, plus a route polyline when road ETA is configured
- **Distance / ETA** prefer Google Directions via admin; otherwise Haversine + rough driving factor
- If coordinates are missing on the leg, **expo-location** geocoding is used when permission is granted
- Use **Expo Go** (not the browser) for maps — `react-native-maps` is mobile-first

### Admin map coordinates

- Journey detail → each leg → **Map coordinates**: geocode from addresses, edit lat/lng, or click the map (requires `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`)

### Configuration

- Grant **location permission** on both apps when prompted
- For **Android** map tiles, add `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY` (Maps SDK for Android) to **both** `apps/customer/.env` and `apps/driver/.env`
- Server geocoding / Directions: `GOOGLE_MAPS_DIRECTIONS_KEY` in `apps/admin/.env.local`
- Optional admin map picker: `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` (Maps JavaScript API)
- Road ETA on phones: `EXPO_PUBLIC_ADMIN_API_URL=http://<your-lan-ip>:3000` (not `localhost` on a physical device)

### Push notifications (driver)

- **Driver app** registers FCM/APNs device tokens in `device_push_tokens` after sign-in (requires a **development build**, not Expo Go).
- **Admin** sends **“New assignment”** when a leg is dispatched, if `FIREBASE_SERVICE_ACCOUNT_JSON` is set in `apps/admin/.env.local`.
- Configure Firebase for `com.fleetairport.driver` (iOS/Android) and paste the service account JSON (single line).

---

## Phase 4 — Flight API sync (admin)

- Open a journey in the admin app → **Flight** → **Sync flight now** uses [Aviationstack](https://aviationstack.com/) from the **Next.js server** (API key is **never** sent to the browser).
- Add to `apps/admin/.env.local`:
  ```
  AVIATIONSTACK_ACCESS_KEY=your_access_key
  ```
- **Flight date** for the API is the scheduled **departure** day, derived from `scheduled_departure`, then `scheduled_arrival`, then journey `trip_start`.
- Check **Adjust leg 1 pickup…** to set leg 1 (airport→hotel) `scheduled_at` to **best arrival time** (actual → estimated → scheduled) **+ `pickup_buffer_minutes`**, only while leg 1 is still `scheduled` or `driver_assigned`.
- Free Aviationstack tiers have **low quotas**; upgrade for production volume. Alternatives (FlightAware, OAG) can replace `fetchFlightFromAviationstack` later.
- Travelers see updated times on the **customer app** after refresh.
- **Scheduled sync (Vercel):** deploy `apps/admin` with `apps/admin/vercel.json` cron (`*/15 * * * *` → `GET /api/cron/sync-flights`). Set `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, and `AVIATIONSTACK_ACCESS_KEY`. Vercel sends `Authorization: Bearer <CRON_SECRET>`. Up to ~15 active journeys per run; leg 1 pickup auto-adjusts when still schedulable.

---

## Phase 5 — Requests & invoicing (admin)

- **Customer requests** (`/requests`, filter with `?status=pending`): list submissions from the traveler app with journey reference, customer profile, type, and status. Open **Review** for payload JSON, internal notes, **approve / reject**, and optional **charge line** on approve (e.g. extra trip). Add **`?journey=<journey_uuid>`** to scope the list to one package (links from journey detail use this). Malformed `journey` values are ignored.
- **Fulfillment workflow** (after approve): approved `extra_trip` requests get a **Create extra leg** form; approved `change_schedule` requests get **Apply schedule change** on an existing leg. Driver and vehicle are assigned **manually** on the journey detail page afterward. Completed legs show as **Locked** in admin.
- **Nav badge**: pending count next to **Requests** in the header; server actions revalidate the admin layout so it drops after approve/reject.
- **Journey billing** on journey detail: **invoice status** (`draft` → **Finalize charges** → **Mark invoiced**), list **charge lines**, **add line** (blocked once **Invoiced**). Aligns with server actions in `apps/admin/src/app/actions/billing.ts` and `requests.ts`.
- **Journeys** table includes an **Invoice** column for at-a-glance status.

No extra env vars beyond existing Supabase keys. Aviationstack (`AVIATIONSTACK_ACCESS_KEY`) remains Phase 4 only.

---

## Phase 6 — Automation & polish

### Road ETA (customer + driver maps)

- Set **`EXPO_PUBLIC_ADMIN_API_URL`** in `apps/customer/.env` and `apps/driver/.env` to your admin base URL.
  - Simulator/emulator: `http://localhost:3000`
  - Physical phone: `http://10.x.x.x:3000` (your PC LAN IP)
- Set **`GOOGLE_MAPS_DIRECTIONS_KEY`** in `apps/admin/.env.local` (enable **Directions API** + **Geocoding API** in Google Cloud).
- Live maps call `GET /api/legs/{legId}/directions` with the session token and show **driving distance/time** plus a **polyline** when available; otherwise fall back to Haversine.

### Manual cron test

```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" https://your-admin.vercel.app/api/cron/sync-flights
```

---

## Leadtracker (AdroFlow) import automation

When AdroFlow confirms a transfer booking, `POST /api/integrations/leadtracker/journey` creates the journey then runs **post-create automation**:

1. **Auto-geocode** all legs (Google Geocoding API — uses `GOOGLE_MAPS_DIRECTIONS_KEY`; airport IATA codes like `JED` / `MAN` are expanded to full airport names).
2. **Auto flight sync** if `AVIATIONSTACK_ACCESS_KEY` is set (same as manual sync; adjusts leg 1 pickup from live arrival ETA).
3. **Default driver assignment** when env vars are set per country:

```env
LEADTRACKER_DEFAULT_DRIVER_ID_SA=<uuid>
LEADTRACKER_DEFAULT_VEHICLE_ID_SA=<uuid>
LEADTRACKER_DEFAULT_DRIVER_ID_GB=<uuid>
LEADTRACKER_DEFAULT_VEHICLE_ID_GB=<uuid>
```

The API response includes `automation` and `automationSummary` (e.g. `geocoded 3/3 legs · flight synced · driver assigned to 3 leg(s)`). AdroFlow shows this in the success toast and invoice audit log.

**Status link-back (Phase 5):** `POST /api/integrations/leadtracker/status` with `{ sourceInvoiceId }` returns live journey + leg progress. AdroFlow edge function accepts `sync_status_only: true` to pull this into `invoice.details.fleet`, show badges on the invoice list, a status panel in the invoice modal, and mark the customer portal **transfer voucher** checklist item when all Fleet legs have drivers assigned.

**Polish & hardening (Phase 7):** `GET /api/integrations/leadtracker/health` reports integration readiness (optional authenticated DB ping). AdroFlow logs `fleet_integration_error` audit rows on Fleet API failures. Runbook: Leadtracker `docs/FLEET-INTEGRATION.md`; smoke test: `scripts/fleet-integration-smoke.ps1`.

---

## Roadmap (later)

| Idea | Scope |
|------|--------|
| — | Customer push (“driver en route”) |
| — | Mapbox alternative to Google Directions |

---

## Monorepo note

Customer and driver apps use a custom `metro.config.js` so Metro resolves `packages/shared` and `packages/mobile` from the repo root. Always run Expo from the app directory or via `npm run customer` / `npm run driver` from the repo root.
