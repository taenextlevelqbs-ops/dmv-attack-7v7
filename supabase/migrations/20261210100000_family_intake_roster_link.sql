alter table public.family_info_intakes
  add column if not exists linked_registration_id uuid references public.tryout_submissions(id);
create index if not exists family_info_intakes_linked_registration_idx
  on public.family_info_intakes(linked_registration_id);