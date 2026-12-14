-- Canal de messages du MJ vers un joueur (migration live_scene_msg_channel, appliquee le 2026-12-14).
-- Une ligne 'msg' dans live_scene et la fonction msg_set, sur le modele de music_set (acces libre comme le reste de Liveplay).
insert into public.live_scene (id, data, rev) values ('msg', '{}'::jsonb, 0) on conflict (id) do nothing;
-- msg_set(p_data) : remplace data par p_data (to, text, id) et ajoute at (heure serveur en ms), incremente rev, renvoie rev.
