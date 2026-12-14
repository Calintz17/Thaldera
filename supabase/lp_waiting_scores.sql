-- Scores du mini-jeu Waiting (migration live_scene_waiting_scores, appliquee le 2026-12-14).
-- Une ligne 'waiting' dans live_scene : data = { philippa, jane, harfang, mj } (meilleur score de chacun, en obstacles franchis).
insert into public.live_scene (id, data, rev) values ('waiting', '{}'::jsonb, 0) on conflict (id) do nothing;
-- waiting_submit(p_who, p_score) : ne garde que le meilleur score. Refuse un nom inconnu ou un score hors 0..100000. Renvoie data.
create or replace function public.waiting_submit(p_who text, p_score integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_data jsonb;
begin
  if p_who not in ('philippa', 'jane', 'harfang', 'mj') then return null; end if;
  if p_score is null or p_score < 0 or p_score > 100000 then return null; end if;
  update live_scene
     set data = jsonb_set(coalesce(data, '{}'::jsonb), array[p_who], to_jsonb(greatest(coalesce((data ->> p_who)::integer, 0), p_score))),
         rev = rev + 1, updated_at = now()
   where id = 'waiting' returning data into v_data;
  return v_data;
end; $$;
grant execute on function public.waiting_submit(text, integer) to anon, authenticated;
