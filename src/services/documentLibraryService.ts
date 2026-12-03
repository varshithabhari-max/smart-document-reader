import { AccessibleFileEntry, SavedDocument } from '../types';

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.txt'];

function getFileType(fileName: string): AccessibleFileEntry['fileType'] | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp')
  ) {
    return 'image';
  }
  if (lower.endsWith('.txt')) return 'text';
  return null;
}

export function cleanFileNameForSearch(name: string): string {
  return name
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function isFolderPickerSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function pickDocumentFolder(): Promise<{
  folderName: string;
  entries: AccessibleFileEntry[];
}> {
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;

  if (!picker) {
    throw new Error(
      'Folder selection is not supported in this browser. Use Choose Multiple Documents instead.',
    );
  }

  const dirHandle = await picker({ mode: 'read' });
  const entries: AccessibleFileEntry[] = [];

  for await (const [name, handle] of (
    dirHandle as unknown as AsyncIterable<[string, FileSystemHandle]>
  )) {
    if (handle.kind !== 'file') continue;
    const fType = getFileType(name);
    if (!fType) continue;

    entries.push({
      id: `folder:${dirHandle.name}:${name}`,
      name,
      cleanName: cleanFileNameForSearch(name),
      fileType: fType,
      source: 'folder',
      handle: handle as FileSystemFileHandle,
    });
  }

  return { folderName: dirHandle.name, entries };
}

export function filesToAccessibleEntries(files: FileList | File[]): AccessibleFileEntry[] {
  const entries: AccessibleFileEntry[] = [];
  for (const file of Array.from(files)) {
    const fType = getFileType(file.name);
    if (!fType) continue;
    entries.push({
      id: `file:${file.name}:${file.size}:${file.lastModified}`,
      name: file.name,
      cleanName: cleanFileNameForSearch(file.name),
      fileType: fType,
      source: 'selected',
      file,
    });
  }
  return entries;
}

export function savedDocsToAccessibleEntries(docs: SavedDocument[]): AccessibleFileEntry[] {
  return docs.map((doc) => ({
    id: `saved:${doc.id}`,
    name: doc.title,
    cleanName: cleanFileNameForSearch(doc.title),
    fileType: doc.sourceType === 'pdf' ? 'pdf' : 'saved',
    source: 'library',
    savedDoc: doc,
  }));
}

export async function resolveEntryToFile(entry: AccessibleFileEntry): Promise<File | null> {
  if (entry.file) return entry.file;
  if (entry.handle) {
    // Request permission again if needed
    const handleAny = entry.handle as unknown as {
      queryPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
      requestPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
    };
    if (handleAny.queryPermission && handleAny.requestPermission) {
      const state = await handleAny.queryPermission({ mode: 'read' });
      if (state !== 'granted') {
        const next = await handleAny.requestPermission({ mode: 'read' });
        if (next !== 'granted') {
          throw new Error('FILE_PERMISSION_DENIED');
        }
      }
    }
    return entry.handle.getFile();
  }
  return null;
}

const STOP_WORDS = new Set([
  'open',
  'find',
  'the',
  'my',
  'a',
  'an',
  'file',
  'named',
  'called',
  'document',
  'please',
  'read',
]);

export function searchAccessibleDocuments(
  rawQuery: string,
  documents: AccessibleFileEntry[],
): AccessibleFileEntry[] {
  const tokens = rawQuery
    .toLowerCase()
    .replace(/[^a-z0-9\s\u0C80-\u0CFF\u0900-\u097F]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP_WORDS.has(t));

  if (tokens.length === 0) return [];

  // Separate optional extension filter (e.g. "pdf", "image") if other keywords also exist
  const extHint = tokens.find((t) => t === 'pdf' || t === 'image' || t === 'text');
  const keywordTokens =
    tokens.length > 1 ? tokens.filter((t) => t !== 'pdf' && t !== 'image' && t !== 'text') : tokens;

  const scored = documents
    .map((doc) => {
      const clean = doc.cleanName || cleanFileNameForSearch(doc.name);
      const haystack = `${clean} ${doc.name.toLowerCase()}`;
      let score = 0;

      const joinedQuery = keywordTokens.join(' ');
      if (clean === joinedQuery) {
        score += 100;
      } else if (clean.includes(joinedQuery)) {
        score += 60;
      }

      let matchedTokenCount = 0;
      for (const tok of keywordTokens) {
        if (haystack.includes(tok)) {
          matchedTokenCount += 1;
          score += 25;
        }
      }

      if (extHint === 'pdf' && doc.fileType === 'pdf') {
        score += 10;
      }
      if (extHint === 'image' && doc.fileType === 'image') {
        score += 10;
      }

      // Require at least one keyword token match
      if (matchedTokenCount === 0) return { doc, score: 0 };
      return { doc, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((s) => s.doc);
}

export function formatReadableFileName(entry: AccessibleFileEntry): string {
  const clean = entry.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
  if (entry.fileType === 'pdf' && !clean.toLowerCase().includes('pdf')) {
    return `${clean} PDF`;
  }
  return clean;
}

export { ALLOWED_EXTENSIONS };
