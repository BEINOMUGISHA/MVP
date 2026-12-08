/**
 * A small ZIP reader.
 *
 * The backup verification needs to look inside an export archive, and the
 * project deliberately does not depend on an archive library: a dependency
 * that can read a file is a dependency that can also be used to write one,
 * and this repository would rather not have that in its tree.
 *
 * The reader understands the part of the ZIP format that Convex exports use:
 * a central directory at the end of the file, with deflate-compressed or
 * stored entries. Convex writes those exports as ZIP64, so the reader
 * follows the archive into the ZIP64 extra field where the real sizes and
 * offsets live. It reads the directory, and it inflates an entry when it
 * needs the bytes; it does not extract to disk.
 */
import { readFileSync, statSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/** One entry in a ZIP archive. */
export interface ZipEntry {
  /** The path inside the archive, with forward slashes. */
  name: string;
  /** The size of the entry once it has been decompressed, in bytes. */
  size: number;
  /** The size of the entry as it sits in the archive, in bytes. */
  compressedSize: number;
  /** 0 for a stored entry, 8 for a deflated one. */
  method: number;
  /** Where the entry's data begins, in bytes from the start of the file. */
  offset: number;
}

/** The bytes that mark a file as a ZIP archive. */
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];

/** The signature that marks the central directory. */
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;

/** The signature that marks the end-of-central-directory record. */
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;

/** The signature that marks the ZIP64 end-of-central-directory locator. */
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;

/** The signature that marks the ZIP64 end-of-central-directory record. */
const ZIP64_DIRECTORY_SIGNATURE = 0x06064b50;

/** The header id of the ZIP64 extended information extra field. */
const ZIP64_EXTRA_ID = 0x0001;

/**
 * The value a 32-bit field takes when the real number is too large for it.
 *
 * This is also the value Convex writes for the size and offset of every
 * entry, whatever the size, because it writes ZIP64.
 */
const ZIP64_SENTINEL = 0xffffffff;

/** A stored entry: the bytes are the bytes. */
const METHOD_STORED = 0;

/** A deflated entry. */
const METHOD_DEFLATED = 8;

/** An archive that has been read, and the directory that describes it. */
interface Archive {
  /** The whole file. */
  buffer: Buffer;
  /** The entries in the central directory. */
  entries: ZipEntry[];
  /** The size of the file when it was read. */
  size: number;
  /** When the file was last changed. */
  mtimeMs: number;
}

/**
 * The archives that have been read.
 *
 * A verification walks the archive once per table, and a production export
 * is not a small file. The archive is held in memory the second time it is
 * asked for, and thrown away if the file on disk has changed underneath.
 */
const archiveCache = new Map<string, Archive>();

/**
 * Whether the file looks like a ZIP archive.
 *
 * The check is on the first four bytes rather than on the extension, because
 * the extension is whatever the person who made the backup called it.
 */
export function looksLikeZip(path: string): boolean {
  const buffer = readFileSync(path);

  if (buffer.length < 4) return false;

  return ZIP_MAGIC.every((byte, index) => buffer[index] === byte);
}

/**
 * Read an archive, or take it from the ones already read.
 *
 * The file is read again if it has changed since it was last read, so a
 * verification that runs against a file somebody is still writing does not
 * read half of one archive and half of another.
 */
function readArchive(path: string): Archive {
  const stat = statSync(path);
  const cached = archiveCache.get(path);

  if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
    return cached;
  }

  const buffer = readFileSync(path);
  const archive: Archive = {
    buffer,
    entries: readEntriesFrom(buffer),
    size: stat.size,
    mtimeMs: stat.mtimeMs,
  };

  archiveCache.set(path, archive);

  return archive;
}

/**
 * Read the central directory of a ZIP archive.
 *
 * The end-of-central-directory record is found by scanning backwards from
 * the end of the file, because the comment field at the end of the record may
 * be of any length.
 */
export function readZipEntries(path: string): ZipEntry[] {
  return readArchive(path).entries;
}

/**
 * Where the central directory is, and how many entries it holds.
 */
interface DirectoryLocation {
  /** The number of entries in the directory. */
  entryCount: number;
  /** Where the directory begins, in bytes from the start of the file. */
  offset: number;
}

/**
 * Find the central directory.
 *
 * The end-of-central-directory record says where the directory is, unless the
 * archive is ZIP64 — then the real numbers are in the ZIP64 record, which
 * the locator in front of it points at.
 */
function readDirectoryLocation(buffer: Buffer): DirectoryLocation {
  let end = -1;
  for (let index = buffer.length - 22; index >= 0; index -= 1) {
    if (buffer.readUInt32LE(index) === END_OF_CENTRAL_DIRECTORY_SIGNATURE) {
      end = index;
      break;
    }
  }

  if (end === -1) {
    throw new Error('That file is not a ZIP archive: no end-of-central-directory record.');
  }

  let entryCount = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);

  if (entryCount === 0xffff || offset === ZIP64_SENTINEL) {
    const locator = end - 20;

    if (
      locator >= 0 &&
      buffer.readUInt32LE(locator) === ZIP64_LOCATOR_SIGNATURE &&
      buffer.readUInt32LE(locator + 4) === 0
    ) {
      const record = Number(buffer.readBigUInt64LE(locator + 8));

      if (
        record >= 0 &&
        record + 56 <= buffer.length &&
        buffer.readUInt32LE(record) === ZIP64_DIRECTORY_SIGNATURE
      ) {
        entryCount = Number(buffer.readBigUInt64LE(record + 32));
        offset = Number(buffer.readBigUInt64LE(record + 48));
      }
    }
  }

  return { entryCount, offset };
}

/**
 * Read the central directory out of an archive that is already in memory.
 */
function readEntriesFrom(buffer: Buffer): ZipEntry[] {
  const directory = readDirectoryLocation(buffer);
  let cursor = directory.offset;

  const entries: ZipEntry[] = [];

  for (let index = 0; index < directory.entryCount; index += 1) {
    if (buffer.readUInt32LE(cursor) !== CENTRAL_DIRECTORY_SIGNATURE) {
      throw new Error('The archive is damaged: its central directory is malformed.');
    }

    const method = buffer.readUInt16LE(cursor + 10);
    let compressedSize = buffer.readUInt32LE(cursor + 20);
    let size = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    let localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString('utf8');
    const extra = buffer.subarray(cursor + 46 + nameLength, cursor + 46 + nameLength + extraLength);

    /*
     * A ZIP64 archive leaves the 32-bit fields at their limit and puts the
     * real numbers in the extra field, in this order: the size, the
     * compressed size, the offset of the local header. Only the fields
     * that were too large for 32 bits are there, so they are read in the
     * same order they are asked for.
     */
    const zip64 = readZip64Extra(extra);
    let at = 0;
    if (size === ZIP64_SENTINEL && at < zip64.length) size = zip64[at++] as number;
    if (compressedSize === ZIP64_SENTINEL && at < zip64.length) {
      compressedSize = zip64[at++] as number;
    }
    if (localHeaderOffset === ZIP64_SENTINEL && at < zip64.length) {
      localHeaderOffset = zip64[at++] as number;
    }

    entries.push({
      name,
      size,
      compressedSize,
      method,
      offset: localHeaderOffset,
    });

    cursor += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

/**
 * The numbers in the ZIP64 extra field of an entry.
 *
 * The extra field is a list of fields, each with a two-byte header id and a
 * two-byte size. The ZIP64 one carries eight-byte numbers.
 */
function readZip64Extra(extra: Buffer): number[] {
  const values: number[] = [];
  let cursor = 0;

  while (cursor + 4 <= extra.length) {
    const id = extra.readUInt16LE(cursor);
    const size = extra.readUInt16LE(cursor + 2);
    const data = extra.subarray(cursor + 4, cursor + 4 + size);

    if (id === ZIP64_EXTRA_ID) {
      let at = 0;
      while (at + 8 <= data.length) {
        values.push(Number(data.readBigUInt64LE(at)));
        at += 8;
      }
    }

    cursor += 4 + size;
  }

  return values;
}

/**
 * The tables an archive holds.
 *
 * A Convex export writes one directory per table. The table's documents are
 * in `<table>/documents.jsonl`, its schema is in
 * `<table>/generated_schema.jsonl`, and the list of tables is in
 * `_tables/documents.jsonl`.
 *
 * The list in `_tables` is the authoritative one — a table that happens to
 * hold no documents still belongs to the archive — so it is read first, and
 * the directories are used to fill in whatever it did not mention.
 */
export function tablesInArchive(path: string): string[] {
  const archive = readArchive(path);
  const tables = new Set<string>();

  const list = archive.entries.find((entry) => entry.name === '_tables/documents.jsonl');
  if (list) {
    for (const row of readEntryData(archive.buffer, list).toString('utf8').split('\n')) {
      const name = tableNameFromRow(row);
      if (name) tables.add(name);
    }
  }

  for (const entry of archive.entries) {
    const match = /^([^/]+)\/documents[^/]*\.jsonl$/.exec(entry.name);
    if (match && !(match[1] as string).startsWith('_')) tables.add(match[1] as string);
  }

  return [...tables].sort();
}

/**
 * The name of a table, read out of one line of the archive's table list.
 */
function tableNameFromRow(row: string): string | undefined {
  const trimmed = row.trim();
  if (!trimmed) return undefined;

  try {
    const parsed = JSON.parse(trimmed) as { name?: unknown };
    return typeof parsed.name === 'string' ? parsed.name : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The number of documents an archive holds for one table.
 *
 * Convex writes the table's documents as JSON Lines — one document a line —
 * so the count is the number of lines across the table's files. The lines
 * are counted without being parsed, which is enough to tell an empty table
 * from a full one.
 */
export function documentCountFor(path: string, table: string): number {
  const archive = readArchive(path);

  let count = 0;

  for (const entry of archive.entries) {
    if (!isDocumentsFileFor(entry.name, table)) continue;
    count += countLines(readEntryData(archive.buffer, entry));
  }

  return count;
}

/**
 * Whether an entry is one of the files holding a table's documents.
 *
 * The schema file sits beside them and must not be counted: it is one line
 * per field, not one line per document.
 */
function isDocumentsFileFor(name: string, table: string): boolean {
  const base = name.slice(name.lastIndexOf('/') + 1);
  if (!base.startsWith('documents') || !base.endsWith('.jsonl')) return false;

  return name.startsWith(`${table}/`) || name.startsWith(`documents/${table}/`);
}

/**
 * The number of lines in a block of text.
 *
 * The last line of a file does not have to end with a newline, and a file
 * that ends without one still holds a document.
 */
function countLines(data: Buffer): number {
  if (data.length === 0) return 0;

  let count = 0;
  for (const byte of data) {
    if (byte === 0x0a) count += 1;
  }

  if (data[data.length - 1] !== 0x0a) count += 1;

  return count;
}

/**
 * The bytes of one entry.
 *
 * The local file header holds the file name and an extra field whose length
 * is not known until the header has been read, so the data begins a little
 * further on than the central directory suggests. A deflated entry is
 * inflated here; the bytes of the archive are not the bytes of the document.
 */
function readEntryData(buffer: Buffer, entry: ZipEntry): Buffer {
  const nameLength = buffer.readUInt16LE(entry.offset + 26);
  const extraLength = buffer.readUInt16LE(entry.offset + 28);
  const start = entry.offset + 30 + nameLength + extraLength;
  const raw = buffer.subarray(start, start + entry.compressedSize);

  if (entry.method === METHOD_STORED) return raw;
  if (entry.method === METHOD_DEFLATED) return inflateRawSync(raw);

  throw new Error(
    `The archive holds an entry compressed in a way this reader does not know (method ${entry.method}).`,
  );
}
