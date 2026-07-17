# Maps, keys & UI checklist

## Why things can feel slow

| Cause | Fix |
|--------|-----|
| First Next.js compile after restart | Wait once; later navigations are faster |
| Admin login used full page reload | Now uses soft `router.replace` |
| Phone calling `localhost` for ETA | Use your PC LAN IP in `EXPO_PUBLIC_ADMIN_API_URL` |
| Directions called on every GPS tick | Customer map now debounces ETA (~450ms) |
| Expo offline / cold Metro start | Keep Metro running; avoid restarting every time |
| Browser for customer/driver maps | Use **Expo Go** — web map is not the main path |

## Keys you must add

### 1) Admin — `apps/admin/.env.local`

```env
NEXT_PUBLIC_SUPABASE_URL=https://traybgperdtzvthjaolc.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
GOOGLE_MAPS_DIRECTIONS_KEY=...          # Directions + Geocoding (server)
NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY=... # optional — clickable admin map picker
```

How to get them:
1. Supabase → Project Settings → API → `anon` + `service_role`
2. Google Cloud Console → enable **Directions API**, **Geocoding API**, **Maps JavaScript API**, **Maps SDK for Android**
3. Create API keys (prefer separate browser vs server keys)

### 2) Customer — `apps/customer/.env`

```env
EXPO_PUBLIC_SUPABASE_URL=https://traybgperdtzvthjaolc.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
EXPO_PUBLIC_ADMIN_API_URL=http://10.x.x.x:3000
EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY=...
```

### 3) Driver — `apps/driver/.env`

Same as customer (same Supabase + Maps Android key + Admin API URL).

## How to check everything

1. **Admin login** → http://localhost:3000  
   Expect SweetAlert on wrong password / no staff access, and fast jump to Journeys.
2. **Geocode a leg** → Journey detail → Map coordinates → Geocode / Save  
   Expect success SweetAlert and green pickup/dropoff badges.
3. **Assign driver** → Assign form → SweetAlert “Assigned”.
4. **Driver app (Expo Go)** → login `daniel.cooper@fleet.example` / `Driver123!Pass`  
   Open a leg → map shows, Start route → location sharing on.
5. **Customer app (Expo Go)** → login a customer → Live map & ETA  
   Expect driver marker + ETA (road if Admin API URL + Directions key are set).

## Quick LAN tip

On Windows PowerShell:

```powershell
ipconfig | findstr IPv4
```

Put that IP into mobile `.env` as `EXPO_PUBLIC_ADMIN_API_URL=http://YOUR_IP:3000`, then restart Expo.
