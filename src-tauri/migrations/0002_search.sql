-- Trigram tokens match any part of a word, in any script, without language settings.
CREATE VIRTUAL TABLE clipboard_search USING fts5 (
    searchable_text,
    content = 'clipboard_items',
    content_rowid = 'id',
    tokenize = 'trigram'
);

-- Deleted text must also leave the index.
INSERT INTO clipboard_search (clipboard_search, rank) VALUES ('secure-delete', 1);
INSERT INTO clipboard_search (clipboard_search) VALUES ('rebuild');

CREATE TRIGGER clipboard_items_search_insert AFTER INSERT ON clipboard_items BEGIN
    INSERT INTO clipboard_search (rowid, searchable_text) VALUES (new.id, new.searchable_text);
END;

CREATE TRIGGER clipboard_items_search_delete AFTER DELETE ON clipboard_items BEGIN
    INSERT INTO clipboard_search (clipboard_search, rowid, searchable_text)
    VALUES ('delete', old.id, old.searchable_text);
END;

CREATE TRIGGER clipboard_items_search_update AFTER UPDATE OF searchable_text ON clipboard_items BEGIN
    INSERT INTO clipboard_search (clipboard_search, rowid, searchable_text)
    VALUES ('delete', old.id, old.searchable_text);
    INSERT INTO clipboard_search (rowid, searchable_text) VALUES (new.id, new.searchable_text);
END;

CREATE INDEX idx_items_source ON clipboard_items (source_application) WHERE source_application IS NOT NULL;
