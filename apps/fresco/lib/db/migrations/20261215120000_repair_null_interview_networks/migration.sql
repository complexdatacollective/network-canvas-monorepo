-- Fresco 3.x created every interview with a JSON null network, replaced only
-- by the participant's first sync. A row still holding null was never saved
-- to, so it gets an empty initial network. The constraint stops a non-object
-- network from being stored again.
UPDATE "Interview"
SET network = jsonb_build_object(
  'ego',   jsonb_build_object('_uid', gen_random_uuid()::text, 'attributes', '{}'::jsonb),
  'nodes', '[]'::jsonb,
  'edges', '[]'::jsonb
)
WHERE jsonb_typeof(network) = 'null';

ALTER TABLE "Interview"
  ADD CONSTRAINT "Interview_network_is_object" CHECK (jsonb_typeof(network) = 'object');
