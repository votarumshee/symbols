export function up(pgm){pgm.sql(`
CREATE TABLE player_directory (
 profile_id text PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
 public_id text NOT NULL UNIQUE CHECK(public_id ~ '^[1-9][0-9]{8}$')
);
CREATE FUNCTION assign_player_number(owner_id text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE candidate text; attempt integer;
BEGIN
 FOR attempt IN 1..100 LOOP
  candidate := (100000000+floor(random()*900000000)::integer)::text;
  INSERT INTO player_directory(profile_id,public_id) VALUES(owner_id,candidate) ON CONFLICT DO NOTHING;
  IF EXISTS(SELECT 1 FROM player_directory WHERE profile_id=owner_id) THEN RETURN; END IF;
 END LOOP;
 RAISE EXCEPTION 'Cannot allocate player ID';
END $$;
SELECT assign_player_number(id) FROM profiles ORDER BY created,id;
CREATE FUNCTION new_player_number() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM assign_player_number(NEW.id); RETURN NEW; END $$;
CREATE TRIGGER new_player_number AFTER INSERT ON profiles FOR EACH ROW EXECUTE FUNCTION new_player_number();
CREATE TABLE friendships (
 sender text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 recipient text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 status text NOT NULL CHECK(status IN ('pending','accepted')),
 created timestamptz NOT NULL DEFAULT now(),CHECK(sender<>recipient),PRIMARY KEY(sender,recipient)
);
CREATE UNIQUE INDEX friendships_pair ON friendships(least(sender,recipient),greatest(sender,recipient));
CREATE INDEX friendships_recipient ON friendships(recipient,status);
CREATE TABLE friend_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sender text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 recipient text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 1000),created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX friend_messages_pair ON friend_messages(least(sender,recipient),greatest(sender,recipient),id DESC);
CREATE TABLE lobby_invites (
 id text PRIMARY KEY,sender text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 recipient text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 arena_id text NOT NULL REFERENCES arenas(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined')),
 expires timestamptz NOT NULL,created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lobby_invites_recipient ON lobby_invites(recipient,state,expires);
CREATE TABLE match_reactions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 arena_id text NOT NULL REFERENCES arenas(id) ON DELETE CASCADE,
 sender text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 emoji text NOT NULL CHECK(emoji IN ('cry','laugh','angry','happy')),created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX match_reactions_arena ON match_reactions(arena_id,id DESC);
CREATE TABLE player_results (
 owner text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 match_id text NOT NULL,at bigint NOT NULL,mode text NOT NULL,won boolean NOT NULL,
 xp bigint NOT NULL,damage numeric NOT NULL,elapsed bigint NOT NULL,
 PRIMARY KEY(owner,match_id)
);
INSERT INTO player_results(owner,match_id,at,mode,won,xp,damage,elapsed)
 SELECT v.profile_id,h->>'id',(h->>'at')::bigint,h->>'mode',h->>'outcome'='win',
 (h->>'xp')::bigint,(h->>'damage')::numeric,(h->>'elapsed')::bigint
 FROM vaults v CROSS JOIN LATERAL jsonb_array_elements(coalesce(v.data->'history','[]')) h
 WHERE h ?& array['id','at','mode','outcome','xp','damage','elapsed'] ON CONFLICT DO NOTHING;
-- Cancel legacy skin listings while returning their escrow. Saved entitlements remain
-- private compatibility data; the active UI and projections always use classic art.
DO $$ DECLARE lot record;
BEGIN
 FOR lot IN SELECT * FROM listings WHERE status='open' AND skin IS NOT NULL FOR UPDATE LOOP
  UPDATE vaults SET data=jsonb_set(jsonb_set(data,'{inventory}',
   jsonb_set(coalesce(data->'inventory','{}'),ARRAY[lot.symbol],to_jsonb(coalesce((data->'inventory'->>lot.symbol)::bigint,0)+1))),
   '{ownedSkins}',jsonb_set(coalesce(data->'ownedSkins','{}'),ARRAY[lot.symbol],coalesce(data->'ownedSkins'->lot.symbol,'[]')||to_jsonb(lot.skin))),
   revision=revision+1,cursor=cursor+1,event_floor=cursor+1 WHERE profile_id=lot.seller;
  DELETE FROM events WHERE owner=lot.seller;
  UPDATE listings SET status='cancelled' WHERE id=lot.id;
 END LOOP;
END $$;
CREATE TABLE email_accounts (
 email text PRIMARY KEY,profile_id text NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
 verified timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE email_challenges (
 id text PRIMARY KEY,email text NOT NULL,owner text REFERENCES profiles(id) ON DELETE CASCADE,
 purpose text NOT NULL CHECK(purpose IN ('bind','login')),code_hash text NOT NULL,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 consumed boolean NOT NULL DEFAULT false,expires timestamptz NOT NULL,created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_challenges_expiry ON email_challenges(expires);
`);}
export function down(pgm){pgm.sql(`DROP TABLE email_challenges,email_accounts,player_results,match_reactions,lobby_invites,friend_messages,friendships;
DROP TRIGGER new_player_number ON profiles;DROP FUNCTION new_player_number();DROP FUNCTION assign_player_number(text);DROP TABLE player_directory;`);}
