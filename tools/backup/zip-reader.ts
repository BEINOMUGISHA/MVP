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
 * stored entries. It reads the directory; it does not extract.
 */
import { readFileSync } from 'node:fs';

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
 * Read the central directory of a ZIP archive.
 *
 * The end-of-central-directory record is found by scanning backwards from the
 * end of the file, because the comment field at the end of the record may be
 * of any length.
 */
export function readZipEntries(path: string): ZipEntry[] {
  const buffer = readFileSync(path);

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

  const entryCount = buffer.readUInt16LE(end + 10);
  let cursor = buffer.readUInt32LE(end + 16);

  const entries: ZipEntry[] = [];

  for (let index = 0; index < entryCount; index += 1) {
    if (buffer.readUInt32LE(cursor) !== CENTRAL_DIRECTORY_SIGNATURE) {
      throw new Error('The archive is damaged: its central directory is malformed.');
    }

    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const size = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString('utf8');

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
 * The tables an archive holds.
 *
 * A Convex export writes one directory per table, under `documents/`. The
 * directory name is the table name, which is what the verification is
 * really after: it wants to know that the tables the platform cannot work
 * without are present.
 */
export function tablesInArchive(path: string): string[] {
  const entries = readZipEntries(path);

  const tables = new Set<string>();

  for (const entry of entries) {
    const match = /^documents\/([^/]+)\//.exec(entry.name);
    if (match) tables.add(match[1] as string);
  }

  return [...tables].sort();
}

/**
 * The number of documents an archive holds for one table.
 *
 * Convex writes one JSON Lines file per thousand documents, so the count is
 * the number of lines across the table's files. The lines are counted
 * without being parsed, which is enough to tell an empty table from a full
 * one.
 */
export function documentCountFor(path: string, table: string): number {
  const buffer = readFileSync(path);
  const entries = readZipEntries(path).filter(
    (entry) => entry.name.startsWith(`documents/${table}/`) && entry.name.endsWith('.jsonl'),
  );

  let count = 0;

  for (const entry of entries) {
    const data = readEntryData(buffer, entry);
    for (const byte of data) {
      if (byte === 0x0a) count += 1;
    }
  }

  return count;
}

/**
 * The bytes of one entry.
 *
 * The local file header holds the file name and an extra field whose length
 * is not known until the header has been read, so the data begins a little
 * further on than the central directory suggests.
 */
function readEntryData(buffer: Buffer, entry: ZipEntry): Uint8Array {
  const nameLength = buffer.readUInt16LE(entry.offset + 26);
  const extraLength = buffer.readUInt16LE(entry.offset + 28);
  const start = entry.offset + 30 + nameLength + extraLength;

  return buffer.subarray(start, start + entry.compressedSize);
}
