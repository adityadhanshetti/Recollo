-- Timestamps are Unix milliseconds in UTC.

CREATE TABLE assets (
    id            INTEGER PRIMARY KEY,
    relative_path TEXT    NOT NULL UNIQUE,
    media_type    TEXT    NOT NULL,
    byte_size     INTEGER NOT NULL CHECK (byte_size >= 0),
    content_hash  TEXT    NOT NULL UNIQUE,
    created_at    INTEGER NOT NULL
) STRICT;

CREATE TABLE clipboard_items (
    id                 INTEGER PRIMARY KEY,
    primary_category   TEXT    NOT NULL
        CHECK (primary_category IN ('text', 'code', 'link', 'image', 'file', 'color')),
    content_hash       TEXT    NOT NULL UNIQUE,
    searchable_text    TEXT    NOT NULL DEFAULT '',
    detected_language  TEXT,
    source_application TEXT,
    first_copied_at    INTEGER NOT NULL,
    last_copied_at     INTEGER NOT NULL,
    copy_count         INTEGER NOT NULL DEFAULT 1 CHECK (copy_count >= 1),
    is_pinned          INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1))
) STRICT;

CREATE INDEX idx_items_recent   ON clipboard_items (last_copied_at DESC, id DESC);
CREATE INDEX idx_items_category ON clipboard_items (primary_category, last_copied_at DESC, id DESC);
CREATE INDEX idx_items_pinned   ON clipboard_items (last_copied_at DESC, id DESC) WHERE is_pinned = 1;

CREATE TABLE clipboard_formats (
    id                INTEGER PRIMARY KEY,
    clipboard_item_id INTEGER NOT NULL REFERENCES clipboard_items (id) ON DELETE CASCADE,
    format_type       TEXT    NOT NULL,
    text_payload      TEXT,
    asset_id          INTEGER REFERENCES assets (id) ON DELETE RESTRICT,
    UNIQUE (clipboard_item_id, format_type),
    CHECK (text_payload IS NOT NULL OR asset_id IS NOT NULL)
) STRICT;

CREATE INDEX idx_formats_asset ON clipboard_formats (asset_id) WHERE asset_id IS NOT NULL;

CREATE TABLE collections (
    id         INTEGER PRIMARY KEY,
    name       TEXT    NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) > 0),
    created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE collection_items (
    collection_id     INTEGER NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
    clipboard_item_id INTEGER NOT NULL REFERENCES clipboard_items (id) ON DELETE CASCADE,
    PRIMARY KEY (collection_id, clipboard_item_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX idx_collection_items_item ON collection_items (clipboard_item_id);

CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE excluded_applications (
    id                     INTEGER PRIMARY KEY,
    application_identifier TEXT    NOT NULL COLLATE NOCASE UNIQUE,
    display_name           TEXT    NOT NULL,
    enabled                INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))
) STRICT;
