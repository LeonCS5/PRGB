-- The external tab catalog was removed from PRGB: the parts registered from it (positive ids; the demo, exercises
-- and repertoire are all <= 0) go too, with their sessions and scores (on delete cascade). Safe to run twice.
delete from public.song_parts where song_id > 0;
