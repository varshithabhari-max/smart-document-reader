import { DatabaseSync } from 'node:sqlite';
import { SERVER_CONFIG } from './config.ts';

export interface StoredSettings {
  language: 'en' | 'kn' | 'hi' | 'te' | 'ta';
  voiceName: string;
  speechRate: number;
  fontSize: number;
  highContrast: boolean;
  autoReadOnScan: boolean;
  audioConfirmations: boolean;
}

export interface SavedDocumentRecord {
  id: number;
  title: string;
  sourceType: 'camera' | 'image' | 'pdf' | 'sample';
  language: string;
  content: string;
  wordCount: number;
  createdAt: string;
}

const DEFAULT_SETTINGS: StoredSettings = {
  language: 'en',
  voiceName: '',
  speechRate: 1.0,
  fontSize: 18,
  highContrast: false,
  autoReadOnScan: false,
  audioConfirmations: true,
};

let db: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (!db) {
    db = new DatabaseSync(SERVER_CONFIG.sqliteDbPath);
    db.exec(`
      CREATE TABLE IF NOT EXISTS accessibility_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        language TEXT NOT NULL DEFAULT 'en',
        voice_name TEXT NOT NULL DEFAULT '',
        speech_rate REAL NOT NULL DEFAULT 1.0,
        font_size INTEGER NOT NULL DEFAULT 18,
        high_contrast INTEGER NOT NULL DEFAULT 0,
        auto_read_on_scan INTEGER NOT NULL DEFAULT 0,
        audio_confirmations INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS saved_documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        source_type TEXT NOT NULL,
        language TEXT NOT NULL,
        content TEXT NOT NULL,
        word_count INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }
  return db;
}

export function initDatabase(): void {
  const database = getDb();
  const row = database.prepare('SELECT id FROM accessibility_settings WHERE id = 1').get();
  if (!row) {
    database
      .prepare(
        `INSERT INTO accessibility_settings
         (id, language, voice_name, speech_rate, font_size, high_contrast, auto_read_on_scan, audio_confirmations, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        DEFAULT_SETTINGS.language,
        DEFAULT_SETTINGS.voiceName,
        DEFAULT_SETTINGS.speechRate,
        DEFAULT_SETTINGS.fontSize,
        DEFAULT_SETTINGS.highContrast ? 1 : 0,
        DEFAULT_SETTINGS.autoReadOnScan ? 1 : 0,
        DEFAULT_SETTINGS.audioConfirmations ? 1 : 0,
        new Date().toISOString(),
      );
  }
}

export function getSettings(): StoredSettings {
  initDatabase();
  const database = getDb();
  const row = database
    .prepare(
      `SELECT language, voice_name, speech_rate, font_size, high_contrast, auto_read_on_scan, audio_confirmations
       FROM accessibility_settings WHERE id = 1`,
    )
    .get() as
    | {
        language: StoredSettings['language'];
        voice_name: string;
        speech_rate: number;
        font_size: number;
        high_contrast: number;
        auto_read_on_scan: number;
        audio_confirmations: number;
      }
    | undefined;

  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    language: row.language,
    voiceName: row.voice_name,
    speechRate: Number(row.speech_rate),
    fontSize: Number(row.font_size),
    highContrast: Boolean(row.high_contrast),
    autoReadOnScan: Boolean(row.auto_read_on_scan),
    audioConfirmations: Boolean(row.audio_confirmations),
  };
}

export function updateSettings(partial: Partial<StoredSettings>): StoredSettings {
  const current = getSettings();
  const validLangs = new Set(['en', 'kn', 'hi', 'te', 'ta']);
  const next: StoredSettings = {
    language:
      partial.language && validLangs.has(partial.language) ? partial.language : current.language,
    voiceName: typeof partial.voiceName === 'string' ? partial.voiceName.slice(0, 200) : current.voiceName,
    speechRate:
      typeof partial.speechRate === 'number'
        ? Math.min(2.0, Math.max(0.5, Number(partial.speechRate.toFixed(2))))
        : current.speechRate,
    fontSize:
      typeof partial.fontSize === 'number'
        ? Math.min(26, Math.max(15, Math.round(partial.fontSize)))
        : current.fontSize,
    highContrast:
      typeof partial.highContrast === 'boolean' ? partial.highContrast : current.highContrast,
    autoReadOnScan:
      typeof partial.autoReadOnScan === 'boolean'
        ? partial.autoReadOnScan
        : current.autoReadOnScan,
    audioConfirmations:
      typeof partial.audioConfirmations === 'boolean'
        ? partial.audioConfirmations
        : current.audioConfirmations,
  };

  const database = getDb();
  database
    .prepare(
      `UPDATE accessibility_settings
       SET language = ?, voice_name = ?, speech_rate = ?, font_size = ?, high_contrast = ?, auto_read_on_scan = ?, audio_confirmations = ?, updated_at = ?
       WHERE id = 1`,
    )
    .run(
      next.language,
      next.voiceName,
      next.speechRate,
      next.fontSize,
      next.highContrast ? 1 : 0,
      next.autoReadOnScan ? 1 : 0,
      next.audioConfirmations ? 1 : 0,
      new Date().toISOString(),
    );

  return next;
}

export function listSavedDocuments(): SavedDocumentRecord[] {
  initDatabase();
  const database = getDb();
  const rows = database
    .prepare(
      `SELECT id, title, source_type, language, content, word_count, created_at
       FROM saved_documents
       ORDER BY id DESC
       LIMIT 50`,
    )
    .all() as Array<{
    id: number;
    title: string;
    source_type: SavedDocumentRecord['sourceType'];
    language: string;
    content: string;
    word_count: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    sourceType: r.source_type,
    language: r.language,
    content: r.content,
    wordCount: r.word_count,
    createdAt: r.created_at,
  }));
}

export function saveDocumentWithConsent(input: {
  title: string;
  sourceType: 'camera' | 'image' | 'pdf' | 'sample';
  language: string;
  content: string;
}): SavedDocumentRecord {
  initDatabase();
  const database = getDb();
  const title = input.title.trim().slice(0, 140) || 'Untitled Document';
  const content = input.content.trim();
  const wordCount = content ? content.split(/\s+/).length : 0;
  const createdAt = new Date().toISOString();

  const result = database
    .prepare(
      `INSERT INTO saved_documents (title, source_type, language, content, word_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(title, input.sourceType, input.language, content, wordCount, createdAt);

  return {
    id: Number(result.lastInsertRowid),
    title,
    sourceType: input.sourceType,
    language: input.language,
    content,
    wordCount,
    createdAt,
  };
}

export function deleteSavedDocument(id: number): boolean {
  initDatabase();
  const database = getDb();
  const result = database.prepare('DELETE FROM saved_documents WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}

export function clearAllSavedDocuments(): void {
  initDatabase();
  const database = getDb();
  database.prepare('DELETE FROM saved_documents').run();
}
