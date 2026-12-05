-- SQLite 3.38+. Logical reconstruction from guest storage, not an upstream SQL dump.
PRAGMA foreign_keys = ON;
CREATE TABLE player (
  player_id TEXT PRIMARY KEY NOT NULL,
  identity_type TEXT NOT NULL CHECK(identity_type IN ('guest','registered'))
);
-- Preserve complete source documents, including unknown fields and empty collections.
CREATE TABLE save_document (
  player_id TEXT NOT NULL REFERENCES player,
  storage_key TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  PRIMARY KEY(player_id, storage_key)
);
CREATE TABLE character_save (
  player_id TEXT NOT NULL REFERENCES player,
  character_id TEXT NOT NULL,
  slot INTEGER NOT NULL,
  name TEXT NOT NULL,
  job TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  level INTEGER NOT NULL, exp INTEGER NOT NULL,
  job_level INTEGER NOT NULL, job_exp INTEGER NOT NULL,
  look_json TEXT NOT NULL CHECK(json_valid(look_json)),
  stats_json TEXT NOT NULL CHECK(json_valid(stats_json)),
  talents_json TEXT NOT NULL CHECK(json_valid(talents_json)),
  starter_given INTEGER NOT NULL, level_rules INTEGER NOT NULL,
  PRIMARY KEY(player_id, character_id), UNIQUE(player_id,slot)
);
CREATE TABLE character_record (
  player_id TEXT NOT NULL, character_id TEXT NOT NULL,
  best_time INTEGER NOT NULL, best_level INTEGER NOT NULL, best_kills INTEGER NOT NULL,
  total_kills INTEGER NOT NULL, runs INTEGER NOT NULL, wins INTEGER NOT NULL, total_time INTEGER NOT NULL,
  PRIMARY KEY(player_id,character_id),
  FOREIGN KEY(player_id,character_id) REFERENCES character_save
);
CREATE TABLE account_save (
  player_id TEXT PRIMARY KEY NOT NULL REFERENCES player, kafra NUMERIC NOT NULL,
  cards_json TEXT NOT NULL, materials_json TEXT NOT NULL, unlocks_json TEXT NOT NULL
);
CREATE TABLE item_instance (
  player_id TEXT NOT NULL REFERENCES player, uid TEXT NOT NULL, item_id TEXT NOT NULL,
  owner_id TEXT, cards_json TEXT NOT NULL CHECK(json_valid(cards_json)),
  PRIMARY KEY(player_id,uid),
  FOREIGN KEY(player_id,owner_id) REFERENCES character_save
);
CREATE TABLE equipment (
  player_id TEXT NOT NULL, character_id TEXT NOT NULL, slot TEXT NOT NULL, uid TEXT NOT NULL,
  PRIMARY KEY(player_id,character_id,slot),
  FOREIGN KEY(player_id,character_id) REFERENCES character_save,
  FOREIGN KEY(player_id,uid) REFERENCES item_instance
);
-- Achievements and pets retain their complete mapped payloads in save_document.
-- Missing timestamps and missing per-run detail stay NULL or absent.
CREATE TABLE run_event (
  player_id TEXT NOT NULL REFERENCES player, event_id TEXT NOT NULL, run_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('periodic','end')), stage TEXT NOT NULL,
  seconds INTEGER NOT NULL, level INTEGER NOT NULL, kills INTEGER NOT NULL, boss_kills INTEGER NOT NULL,
  result TEXT NOT NULL, event_at INTEGER NOT NULL, received_at INTEGER NOT NULL,
  PRIMARY KEY(player_id,event_id)
);
CREATE INDEX run_history ON run_event(player_id,run_id,event_at);
