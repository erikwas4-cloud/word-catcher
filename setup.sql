-- Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.word_catcher_words (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id uuid not null,
  lang text not null check (lang in ('ko', 'ja')),
  word text not null,
  reading text not null default '',
  meaning text not null default '',
  source text not null default '',
  grp text not null default '',
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

create or replace function public.word_catcher_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.synced_at := now();
  return new;
end $$;

drop trigger if exists word_catcher_touch on public.word_catcher_words;
create trigger word_catcher_touch before insert or update on public.word_catcher_words
  for each row execute function public.word_catcher_touch();

alter table public.word_catcher_words enable row level security;
drop policy if exists "own words" on public.word_catcher_words;
create policy "own words" on public.word_catcher_words for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.word_catcher_words from anon;
grant select, insert, update, delete on public.word_catcher_words to authenticated;
