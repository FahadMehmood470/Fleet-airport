export type LeadtrackerIntegrationChecks = {
  integrationSecret: boolean;
  googleMaps: boolean;
  aviationStack: boolean;
  supabaseServiceRole: boolean;
  defaultDispatchSa: boolean;
  defaultDispatchGb: boolean;
};

export function getLeadtrackerIntegrationChecks(
  env: NodeJS.ProcessEnv = process.env,
): LeadtrackerIntegrationChecks {
  return {
    integrationSecret: !!env.LEADTRACKER_INTEGRATION_SECRET?.trim(),
    googleMaps: !!env.GOOGLE_MAPS_DIRECTIONS_KEY?.trim(),
    aviationStack: !!env.AVIATIONSTACK_ACCESS_KEY?.trim(),
    supabaseServiceRole: !!env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    defaultDispatchSa:
      !!env.LEADTRACKER_DEFAULT_DRIVER_ID_SA?.trim() &&
      !!env.LEADTRACKER_DEFAULT_VEHICLE_ID_SA?.trim(),
    defaultDispatchGb:
      !!env.LEADTRACKER_DEFAULT_DRIVER_ID_GB?.trim() &&
      !!env.LEADTRACKER_DEFAULT_VEHICLE_ID_GB?.trim(),
  };
}

export function leadtrackerIntegrationReady(checks: LeadtrackerIntegrationChecks): boolean {
  return checks.integrationSecret && checks.supabaseServiceRole;
}
