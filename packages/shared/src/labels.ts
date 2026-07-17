export const LEG_TYPE_LABELS = {
  airport_to_hotel: "Airport → Hotel",
  hotel_to_hotel: "Hotel → Hotel",
  hotel_to_airport: "Hotel → Airport",
  extra: "Extra trip",
} as const;

export const JOURNEY_STATUS_LABELS = {
  draft: "Draft",
  confirmed: "Confirmed",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
} as const;

export const COUNTRY_LABELS = {
  GB: "United Kingdom",
  SA: "Saudi Arabia",
} as const;

export const LEG_STATUS_LABELS = {
  scheduled: "Scheduled",
  driver_assigned: "Driver assigned",
  en_route_to_pickup: "En route to pickup",
  arrived: "Arrived",
  passenger_on_board: "On board",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No show",
} as const;

export const REQUEST_STATUS_LABELS = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
} as const;

export const INVOICE_STATUS_LABELS = {
  draft: "Draft",
  finalized: "Finalized",
  invoiced: "Invoiced",
} as const;

/** Mobile app uses these `request_type` string values. */
export const REQUEST_TYPE_LABELS: Record<string, string> = {
  extra_trip: "Extra trip / transfer",
  change_schedule: "Change time or addresses",
  other: "Other",
};

export const USER_ROLE_LABELS = {
  super_admin: "Super admin",
  admin: "Admin",
  accountant: "Accountant",
  driver: "Driver",
  customer: "Customer",
} as const;

export const STAFF_ROLES = ["super_admin", "admin", "accountant"] as const;
export const USER_MANAGER_ROLES = ["super_admin", "admin"] as const;
/** Ops staff who may mutate journeys, legs, dispatch, requests (not accountants). */
export const OPS_ADMIN_ROLES = ["super_admin", "admin"] as const;
/** Minimum password length for created / reset accounts. */
export const MIN_PASSWORD_LENGTH = 12;
