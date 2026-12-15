-- Driver pickup-wait settings. Defaults match the product: 2 free minutes, 10 extra a rider can buy.
alter table public.driver_rates
  add column pickup_grace_minutes integer not null default 2
    check (pickup_grace_minutes between 0 and 5),
  add column max_extra_pickup_wait_minutes integer not null default 10
    check (max_extra_pickup_wait_minutes between 0 and 20);
