-- ═══════════════════════════════════════════════════════════════════════════
-- PHASE 7: COLOURWAYS SAVED WITH A DESIGN. PROPOSED, NOT YET RUN (24 Dec 2026).
-- Run once in the Supabase SQL Editor. Safe to run again. Changes no existing data.
-- Until it is run, the app still works: the Tech Pack page just says colourways
-- cannot be saved yet (they still go into the PDF).
-- ═══════════════════════════════════════════════════════════════════════════

-- A list of extra colourways: [{ "id": "...", "fabric_id": "<uuid>|null", "button_colour": "#rrggbb"|null }]
-- (colourway 1 is always the design itself). At most 5 extras.
alter table public.designs
  add column if not exists colourways jsonb not null default '[]'::jsonb;

alter table public.designs drop constraint if exists designs_colourways_shape;
alter table public.designs
  add constraint designs_colourways_shape check (
    jsonb_typeof(colourways) = 'array' and jsonb_array_length(colourways) <= 5
  );

-- Row Level Security and the table grants already cover every column of designs
-- ("Users can manage own designs"), so nothing else is needed.
notify pgrst, 'reload schema';

-- CHECK (read-only), should return one row, jsonb, '[]':
-- select column_name, data_type, column_default from information_schema.columns
--  where table_schema = 'public' and table_name = 'designs' and column_name = 'colourways';

-- ROLLBACK (only if you want the column gone; it deletes the saved colourways, nothing else):
-- alter table public.designs drop constraint if exists designs_colourways_shape;
-- alter table public.designs drop column if exists colourways;
