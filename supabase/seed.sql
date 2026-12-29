-- Fake local accounts for the rider app. Nothing here is a secret.
-- Sign in with the email magic link. Local mail is at http://127.0.0.1:54324.
-- rider@example.com is a rider with a saved place.
-- driver@example.com is an approved driver with a car, rates, and one receipt.

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change,
  email_change_token_new
) values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111111',
  'authenticated',
  'authenticated',
  'rider@example.com',
  extensions.crypt('local-seed-not-for-sign-in', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"],"app_role":"rider"}'::jsonb,
  '{"full_name":"Alex Rivera"}'::jsonb,
  now(),
  now(),
  '',
  '',
  '',
  ''
), (
  '00000000-0000-0000-0000-000000000000',
  '33333333-3333-4333-8333-333333333333',
  'authenticated',
  'authenticated',
  'driver@example.com',
  extensions.crypt('local-seed-not-for-sign-in', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"],"app_role":"driver"}'::jsonb,
  '{"full_name":"Sam"}'::jsonb,
  now(),
  now(),
  '',
  '',
  '',
  ''
);

insert into auth.identities (
  user_id,
  provider,
  provider_id,
  identity_data,
  last_sign_in_at,
  created_at,
  updated_at
) values (
  '11111111-1111-4111-8111-111111111111',
  'email',
  '11111111-1111-4111-8111-111111111111',
  '{"sub":"11111111-1111-4111-8111-111111111111","email":"rider@example.com","email_verified":true}'::jsonb,
  now(),
  now(),
  now()
), (
  '33333333-3333-4333-8333-333333333333',
  'email',
  '33333333-3333-4333-8333-333333333333',
  '{"sub":"33333333-3333-4333-8333-333333333333","email":"driver@example.com","email_verified":true}'::jsonb,
  now(),
  now(),
  now()
);

insert into public.saved_places (id, user_id, label, subtitle, latitude, longitude)
values (
  '66666666-6666-4666-8666-666666666666',
  '11111111-1111-4111-8111-111111111111',
  'North Park',
  'University Ave, San Diego',
  32.748,
  -117.129
);

insert into public.driver_profiles (user_id, first_name)
values ('33333333-3333-4333-8333-333333333333', 'Sam');

insert into public.vehicles (
  driver_user_id,
  wheelchair_accessible,
  wav_verified,
  carries_folding_wheelchair,
  make,
  model,
  color,
  model_year,
  plate,
  seats
) values (
  '33333333-3333-4333-8333-333333333333',
  false,
  false,
  true,
  'Honda',
  'Civic',
  'gray',
  2016,
  '7ABC123',
  5
);

insert into public.driver_approvals (driver_user_id, status, decided_at)
values ('33333333-3333-4333-8333-333333333333', 'approved', now());

-- 92 cents per mile and 30 cents per minute, in engine microcents.
insert into public.driver_rates (user_id, per_mile_microcents, per_minute_microcents, minimum_fare_cents)
values ('33333333-3333-4333-8333-333333333333', 92000000, 30000000, null);

insert into public.driver_earnings (driver_user_id, cents, occurred_at, route_label)
values (
  '33333333-3333-4333-8333-333333333333',
  1306,
  '2026-12-05T19:05:00Z',
  'North Park to Ocean Beach Pier'
);

insert into public.booked_trips (id, rider_user_id, driver_user_id, status, pickup_label, dropoff_label)
values (
  '55555555-5555-4555-8555-555555555555',
  '11111111-1111-4111-8111-111111111111',
  '33333333-3333-4333-8333-333333333333',
  'completed',
  'North Park',
  'Ocean Beach Pier'
);

-- Local pilot settlement uses the ledger when Stripe is not configured.
-- Production keeps ledger_only_settlement off until the operator turns it on.
update public.operator_ride_settings
set ledger_only_settlement = true
where id = 1;

-- Driver lines 612+490+204 and operator lines 112+71+28 equal the 1517 cent quote.
insert into public.receipts (
  id,
  rider_user_id,
  completed_at,
  pickup_label,
  dropoff_label,
  car,
  quoted_total_cents,
  hold_release_cents,
  tip_cents,
  driver_lines,
  operator_lines
) values (
  '44444444-4444-4444-8444-444444444444',
  '11111111-1111-4111-8111-111111111111',
  '2026-12-05T19:05:00Z',
  'North Park',
  'Ocean Beach Pier',
  'Honda Civic',
  1517,
  0,
  0,
  '[{"label":"Per-minute","amountCents":612},{"label":"Per-mile","amountCents":490},{"label":"Pickup drive","amountCents":204}]'::jsonb,
  '[{"label":"Ride-period insurance","amountCents":112,"costType":"Ride-period insurance"},{"label":"Card processing","amountCents":71,"costType":"Card processing"},{"label":"Servers and hosting","amountCents":28,"costType":"Servers and hosting"}]'::jsonb
);
