-- Extend staff roles and broaden is_admin() for admin-portal RLS (super_admin, admin, accountant).
-- NOTE: enum values must be added in a separate migration before updating functions.

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'super_admin';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'accountant';
