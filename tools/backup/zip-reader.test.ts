import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { deflateRawSync } from 'node:zlib';

import { documentCountFor, looksLikeZip, tablesInArchive } from './zip-reader.js';

/**
 * The reader for a Convex export archive.
 *
 * The archive is what stands between the platform and losing everything, and
 * the first time it was pointed at a real export it found nothing at all:
 * the reader was looking for the tables in the wrong place, it was counting
 * the bytes of the archive rather than the lines of the documents, and it
 * had never heard of ZIP64 — which is what Convex writes. The test below is
 * built on the shape a real export has, in both of the shapes a ZIP archive
 * can take, so that a change in any of them is caught here rather than at
 * two in the morning.
 */

/** One file inside an archive. */
interface ArchiveFile {
  /** Its path inside the archive. */
  name: string;
  /** What it holds. */
  contents: string;
}

/** The value a 32-bit field takes when the real number is in the extra field. */
const ZIP64_SENTINEL = 0xffffffff;

/**
 * Build a ZIP archive.
 *
 * The archive is written by hand so the test does not need an archive
 * library of its own — the same rule the reader follows. The entries are
 * deflated, because that is what Convex writes, and a reader that forgets to
 * inflate them sees nothing but noise.
 *
 * With `zip64`, the archive is written the way Convex writes it: the sizes
 * and the offset are left at their limit in the central directory, and the
 * real numbers are in the ZIP64 extra field.
 */
function buildArchive(files: ArchiveFile[], zip64 = false): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const contents = Buffer.from(file.contents, 'utf8');
    const compressed = deflateRawSync(contents);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(zip64 ? 45 : 20, 4);
    local.writeUInt16LE(zip64 ? 0x0008 : 0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(zip64 ? 0 : compressed.length, 18);
    local.writeUInt32LE(zip64 ? 0 : contents.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    parts.push(local, name, compressed);

    if (zip64) {
      // The descriptor that follows the bytes, because the local header
      // does not say how long they are.
      const descriptor = Buffer.alloc(16);
      descriptor.writeUInt32LE(0x08074b50, 0);
      descriptor.writeUInt32LE(0, 4);
      descriptor.writeUInt32LE(compressed.length, 8);
      descriptor.writeUInt32LE(contents.length, 12);
      parts.push(descriptor);
    }

    const extra = zip64 ? zip64Extra(contents.length, compressed.length, offset) : Buffer.alloc(0);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(zip64 ? ZIP64_SENTINEL : compressed.length, 20);
    central.writeUInt32LE(zip64 ? ZIP64_SENTINEL : contents.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(zip64 ? ZIP64_SENTINEL : offset, 42);

    directory.push(central, name, extra);

    offset += local.length + name.length + compressed.length + (zip64 ? 16 : 0);
  }

  const centralDirectory = Buffer.concat(directory);

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...parts, centralDirectory, end]);
}

/**
 * The ZIP64 extended information extra field of an entry.
 *
 * It carries three eight-byte numbers: the size, the compressed size and
 * the offset of the local header.
 */
function zip64Extra(size: number, compressedSize: number, offset: number): Buffer {
  const extra = Buffer.alloc(28);
  extra.writeUInt16LE(0x0001, 0);
  extra.writeUInt16LE(24, 2);
  extra.writeBigUInt64LE(BigInt(size), 4);
  extra.writeBigUInt64LE(BigInt(compressedSize), 12);
  extra.writeBigUInt64LE(BigInt(offset), 20);

  return extra;
}

/**
 * Write an archive to a temporary file and hand back its path.
 */
function writeArchive(files: ArchiveFile[], zip64 = false): string {
  const directory = mkdtempSync(join(tmpdir(), 'webinfo-net-backup-'));
  const path = join(directory, 'export.zip');
  writeFileSync(path, buildArchive(files, zip64));

  return path;
}

/**
 * The files a Convex export holds.
 *
 * This is the shape of a real export: the list of tables, one directory per
 * table with its documents and its schema, and the storage for uploaded
 * files.
 */
function exportFiles(): ArchiveFile[] {
  return [
    { name: 'README.md', contents: '# Convex export\n' },
    {
      name: '_tables/documents.jsonl',
      contents: '{"name":"agencies","id":10001}\n{"name":"users","id":10002}\n',
    },
    {
      name: 'agencies/documents.jsonl',
      contents: '{"_id":"a1","name":"First agency"}\n{"_id":"a2","name":"Second agency"}\n',
    },
    {
      name: 'agencies/generated_schema.jsonl',
      contents: '{"_id":"1","name":"name","type":"string"}\n',
    },
    {
      name: 'users/documents.jsonl',
      contents: '{"_id":"u1"}\n{"_id":"u2"}\n{"_id":"u3"}\n',
    },
    {
      name: 'users/generated_schema.jsonl',
      contents: '{"_id":"1","name":"email","type":"string"}\n',
    },
    { name: '_storage/abc123/def456', contents: 'a photograph' },
  ];
}

describe('reading an export archive', () => {
  it('finds the tables the archive holds', () => {
    const path = writeArchive(exportFiles());

    assert.deepEqual(tablesInArchive(path), ['agencies', 'users']);
  });

  it('finds the tables in a ZIP64 archive', () => {
    const path = writeArchive(exportFiles(), true);

    assert.deepEqual(tablesInArchive(path), ['agencies', 'users']);
  });

  it('counts the documents in a table', () => {
    const path = writeArchive(exportFiles());

    assert.equal(documentCountFor(path, 'agencies'), 2);
    assert.equal(documentCountFor(path, 'users'), 3);
  });

  it('counts the documents in a ZIP64 archive', () => {
    const path = writeArchive(exportFiles(), true);

    assert.equal(documentCountFor(path, 'agencies'), 2);
    assert.equal(documentCountFor(path, 'users'), 3);
  });

  it('does not count the schema file as documents', () => {
    const path = writeArchive(exportFiles());

    // The users table holds three documents and a one-line schema. The
    // schema is not a document, and a backup that says it is would send
    // somebody looking for a user that was never there.
    assert.equal(documentCountFor(path, 'users'), 3);
  });

  it('counts a last line that has no newline after it', () => {
    const path = writeArchive([
      { name: 'users/documents.jsonl', contents: '{"_id":"u1"}\n{"_id":"u2"}\n{"_id":"u3"}' },
    ]);

    assert.equal(documentCountFor(path, 'users'), 3);
  });

  it('counts an empty table as no documents', () => {
    const path = writeArchive([{ name: 'users/documents.jsonl', contents: '' }]);

    assert.equal(documentCountFor(path, 'users'), 0);
  });

  it('counts an empty table in a ZIP64 archive as no documents', () => {
    const path = writeArchive([{ name: 'users/documents.jsonl', contents: '' }], true);

    assert.equal(documentCountFor(path, 'users'), 0);
  });

  it('knows a table the archive lists but holds nothing for', () => {
    const path = writeArchive([
      {
        name: '_tables/documents.jsonl',
        contents: '{"name":"users","id":10002}\n{"name":"emptyTable","id":10003}\n',
      },
      { name: 'users/documents.jsonl', contents: '{"_id":"u1"}\n' },
    ]);

    assert.deepEqual(tablesInArchive(path), ['emptyTable', 'users']);
  });

  it('knows a file that is not an archive', () => {
    const directory = mkdtempSync(join(tmpdir(), 'webinfo-net-backup-'));
    const path = join(directory, 'notes.txt');
    writeFileSync(path, 'this is not an archive\n');

    assert.equal(looksLikeZip(path), false);
  });

  it('knows an archive when it is one', () => {
    const path = writeArchive(exportFiles());

    assert.equal(looksLikeZip(path), true);
  });
});
