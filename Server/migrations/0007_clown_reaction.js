export function up(pgm){pgm.sql(`ALTER TABLE match_reactions DROP CONSTRAINT match_reactions_emoji_check;
ALTER TABLE match_reactions ADD CONSTRAINT match_reactions_emoji_check CHECK(emoji IN ('cry','laugh','angry','happy','clown'));`);}
export function down(pgm){pgm.sql(`DELETE FROM match_reactions WHERE emoji='clown';
ALTER TABLE match_reactions DROP CONSTRAINT match_reactions_emoji_check;
ALTER TABLE match_reactions ADD CONSTRAINT match_reactions_emoji_check CHECK(emoji IN ('cry','laugh','angry','happy'));`);}
