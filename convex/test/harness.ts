/**
 * An in-memory Convex runtime for the test suite.
 *
 * Convex's own test helper needs a live deployment, which the test suite
 * cannot assume. This module provides the same surface the backend uses —
 * `ctx.db` with index scans, `ctx.auth` with a settable identity and
 * `ctx.storage` with upload URLs — backed by a plain map of documents.
 *
 * The important part is that the store is driven by the real schema:
 *
 *  - every write is validated against the table's Convex validator, so a
 *    document that the deployed database would reject is rejected here too;
 *  - every index scan uses the index definitions from the schema, so a query
 *    that names an index the schema does not declare fails in the test as it
 *    would in production.
 *
 * The result is that the tests exercise the real handlers, the real schema
 * and the real permission rules, without a deployment.
 */
import { getFunctionName } from 'convex/server';

import schema from '../schema.js';
import type { Doc, Id, TableName } from '../lib/types.js';

/* -------------------------------------------------------------------------- */
/* The scheduled sweep's secret                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The sweep secret the tests run with.
 *
 * The scheduled sweeps are closed to the public: they are only run by the
 * scheduled job, which proves itself with the deployment's `SWEEP_SECRET`.
 * The tests drive the same functions, so they need the same secret.
 *
 * It is set on the process environment here, where the backend reads it from,
 * and it is a value that exists only inside the test run.
 */
export const SWEEP_SECRET = 'test-sweep-secret';

process.env.SWEEP_SECRET = SWEEP_SECRET;

/* -------------------------------------------------------------------------- */
/* Schema access                                                               */
/* -------------------------------------------------------------------------- */

/** The JSON shape Convex exposes for a table's validator. */
interface ValidatorField {
  fieldType: ValidatorType;
  optional: boolean;
}

interface ValidatorType {
  type: string;
  value?: unknown;
  keys?: ValidatorType;
  values?: ValidatorField;
  tableName?: string;
}

interface TableDefinition {
  indexes: Array<{ indexDescriptor: string; fields: string[] }>;
  validator: { json: ValidatorType & { value?: Record<string, ValidatorField> } };
}

const tables = (schema.tables ?? {}) as unknown as Record<string, TableDefinition>;

/** The index definitions of a table, keyed by index name. */
function indexesOf(table: string): Record<string, string[]> {
  const definition = tables[table];
  if (!definition) return {};

  const result: Record<string, string[]> = {};
  for (const index of definition.indexes ?? []) {
    result[index.indexDescriptor] = index.fields;
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Validate a value against a Convex validator description.
 *
 * This mirrors the subset of the Convex validator language the schema uses:
 * objects with optional fields, arrays, unions, literals, records and ids.
 */
function checkValue(value: unknown, type: ValidatorType, path: string): void {
  switch (type.type) {
    case 'any':
      return;

    case 'string':
      if (typeof value !== 'string') {
        throw new Error(`Expected a string at ${path}, received ${typeof value}`);
      }
      return;

    case 'number':
    case 'float64':
      if (typeof value !== 'number' || Number.isNaN(value)) {
        throw new Error(`Expected a number at ${path}, received ${typeof value}`);
      }
      return;

    case 'int64':
    case 'bigint':
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        throw new Error(`Expected a whole number at ${path}`);
      }
      return;

    case 'boolean':
      if (typeof value !== 'boolean') {
        throw new Error(`Expected a boolean at ${path}, received ${typeof value}`);
      }
      return;

    case 'null':
      if (value !== null) {
        throw new Error(`Expected null at ${path}`);
      }
      return;

    case 'bytes':
      if (!(value instanceof Uint8Array)) {
        throw new Error(`Expected bytes at ${path}`);
      }
      return;

    case 'literal':
      if (value !== type.value) {
        throw new Error(`Expected ${JSON.stringify(type.value)} at ${path}`);
      }
      return;

    case 'id':
      if (typeof value !== 'string') {
        throw new Error(`Expected a document id at ${path}`);
      }
      return;

    case 'union': {
      const members = (type.value ?? []) as ValidatorType[];
      for (const member of members) {
        try {
          checkValue(value, member, path);
          return;
        } catch {
          // Try the next member of the union.
        }
      }
      throw new Error(`Value at ${path} does not match any member of the union`);
    }

    case 'array': {
      if (!Array.isArray(value)) {
        throw new Error(`Expected an array at ${path}`);
      }
      const element = type.value as ValidatorType;
      value.forEach((item, index) => checkValue(item, element, `${path}[${index}]`));
      return;
    }

    case 'record': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error(`Expected an object at ${path}`);
      }
      for (const [key, item] of Object.entries(value)) {
        checkValue(key, type.keys as ValidatorType, `${path}.${key}`);
        checkValue(item, type.values?.fieldType as ValidatorType, `${path}.${key}`);
      }
      return;
    }

    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error(`Expected an object at ${path}`);
      }

      const fields = (type.value ?? {}) as Record<string, ValidatorField>;
      const record = value as Record<string, unknown>;

      for (const [name, field] of Object.entries(fields)) {
        const present = record[name] !== undefined;

        if (!present) {
          if (!field.optional) {
            throw new Error(`Missing required field "${name}" at ${path}`);
          }
          continue;
        }

        checkValue(record[name], field.fieldType, `${path}.${name}`);
      }
      return;
    }

    default:
      throw new Error(`Unsupported validator type "${type.type}" at ${path}`);
  }
}

/** Validate a whole document against the table's validator. */
function validateDocument(table: string, document: Record<string, unknown>): void {
  const definition = tables[table];
  if (!definition) throw new Error(`Unknown table "${table}"`);

  const validator = definition.validator.json;
  checkValue(document, validator, table);
}

/* -------------------------------------------------------------------------- */
/* The store                                                                   */
/* -------------------------------------------------------------------------- */

interface StoredDocument {
  _id: string;
  _creationTime: number;
  [key: string]: unknown;
}

/**
 * The in-memory database.
 *
 * One store per test file, so each test starts from an empty world.
 *
 * The store also keeps the bookkeeping a real database keeps: a version
 * counter that advances on every committed write, and the version at which
 * each document was last written. Together they let a transaction notice
 * that the data it read has changed underneath it — which is how the test
 * suite reproduces Convex's behaviour when two functions touch the same
 * document at the same time.
 */
export class ConvexTestStore {
  private readonly documents = new Map<string, StoredDocument>();

  private counter = 0;

  /** Advances on every committed write. */
  private version = 0;

  /** The version at which each document was last written. */
  private readonly writeVersion = new Map<string, number>();

  /** The signed-in identity, or null for an anonymous caller. */
  identity: { subject: string; email?: string; mfaVerified?: boolean } | null = null;

  /** The files uploaded through the fake storage, keyed by storage id. */
  readonly storage = new Map<string, string>();
  readonly storageMetadata = new Map<string, { contentType: string; size: number }>();

  /** The upload URLs handed out, keyed by the URL itself. */
  readonly uploadUrls = new Map<string, string>();

  /**
   * The internal functions an action may call.
   *
   * An action reaches the database through `ctx.runQuery` and
   * `ctx.runMutation`, and those calls land on a function the browser cannot
   * call. The registry is keyed by the function's full name — the module path
   * and the function name, separated by a colon — which is what the reference
   * carries.
   */
  readonly internal = new Map<string, RegisteredFunction<never, unknown>>();

  /** Make an internal function available to the actions that call it. */
  registerInternal(name: string, fn: RegisteredFunction<never, unknown>): void {
    this.internal.set(name, fn);
  }

  /* ---------------------------------------------------------------------- */
  /* Documents                                                              */
  /* ---------------------------------------------------------------------- */

  /**
   * Reserve an id for a new document.
   *
   * The id is reserved immediately, even if the transaction that asked for it
   * is abandoned, because Convex never reuses an id either.
   */
  reserveId(table: string): { id: string; creationTime: number } {
    this.counter += 1;
    return {
      id: `${table}|${String(this.counter).padStart(6, '0')}`,
      creationTime: 1700000000000 + this.counter,
    };
  }

  insert<Table extends TableName>(table: Table, document: Record<string, unknown>): Id<Table> {
    validateDocument(table, document);

    const { id, creationTime } = this.reserveId(table);

    this.documents.set(id, {
      _id: id,
      _creationTime: creationTime,
      ...document,
    });
    this.writeVersion.set(id, ++this.version);

    return id as Id<Table>;
  }

  /**
   * Read a document.
   *
   * The table is worked out from the id, so a test that holds a listing id
   * gets a listing document back rather than the union of every table.
   */
  get<Table extends TableName>(id: Id<Table>): Doc<Table> | null;
  get(id: string): StoredDocument | null;
  get(id: string): StoredDocument | null {
    const document = this.documents.get(id);
    if (!document) return null;
    return document;
  }

  patch(id: string, patch: Record<string, unknown>): void {
    const existing = this.documents.get(id);
    if (!existing) throw new Error(`No document with id "${id}"`);

    const updated = { ...existing };

    for (const [key, value] of Object.entries(patch)) {
      // Convex removes a field when it is patched with `undefined`.
      if (value === undefined) {
        delete updated[key];
      } else {
        updated[key] = value;
      }
    }

    validateDocument(existing._id.split('|')[0] as string, updated);
    this.documents.set(id, updated);
    this.writeVersion.set(id, ++this.version);
  }

  remove(id: string): void {
    this.documents.delete(id);
    this.writeVersion.set(id, ++this.version);
  }

  /** Every document in a table, in insertion order. */
  all(table: string): StoredDocument[] {
    return [...this.documents.values()].filter((document) => document._id.startsWith(`${table}|`));
  }

  /* ---------------------------------------------------------------------- */
  /* Transactions                                                           */
  /* ---------------------------------------------------------------------- */

  /** The version the store is currently at. */
  get currentVersion(): number {
    return this.version;
  }

  /** The version at which a document was last written, if it has been. */
  versionOf(id: string): number | undefined {
    return this.writeVersion.get(id);
  }

  /** Whether any document in a table has been written since a version. */
  tableWrittenSince(table: string, version: number): boolean {
    const prefix = `${table}|`;

    for (const [id, writtenAt] of this.writeVersion) {
      if (writtenAt > version && id.startsWith(prefix)) return true;
    }

    return false;
  }

  /** Begin a transaction against the current state of the store. */
  beginTransaction(): TestTransaction {
    return new TestTransaction(this, this.version);
  }

  /** Apply a transaction's changes. */
  commit(transaction: TestTransaction): void {
    for (const [id, write] of transaction.pending) {
      if (write.kind === 'delete') {
        this.documents.delete(id);
      } else {
        this.documents.set(id, write.document!);
      }

      this.writeVersion.set(id, ++this.version);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Identity                                                               */
  /* ---------------------------------------------------------------------- */

  /** Sign in as the user with the given auth subject. */
  signIn(subject: string): void {
    // Test identities model the external identity provider's signed MFA claim.
    this.identity = { subject, mfaVerified: true };
  }

  /** Sign out. */
  signOut(): void {
    this.identity = null;
  }

  /* ---------------------------------------------------------------------- */
  /* Storage                                                                */
  /* ---------------------------------------------------------------------- */

  async generateUploadUrl(): Promise<string> {
    const url = `https://storage.test/upload/${String(this.counter + 1)}`;
    this.uploadUrls.set(url, 'pending');
    return url;
  }

  async getUrl(storageId: string): Promise<string | null> {
    return this.storage.get(storageId) ?? null;
  }

  /** Put a file into the fake storage, as an upload would. */
  putFile(
    storageId: string,
    url: string,
    metadata?: { contentType: string; size: number },
  ): void {
    this.storage.set(storageId, url);
    if (metadata) this.storageMetadata.set(storageId, metadata);
  }
}

/* -------------------------------------------------------------------------- */
/* Transactions                                                                 */
/* -------------------------------------------------------------------------- */

/** A pending change to a document. */
interface PendingWrite {
  kind: 'put' | 'delete';
  document?: StoredDocument;
}

/** A source of documents, so a query can be built over a store or a transaction. */
interface DocumentSource {
  all(table: string): StoredDocument[];
}

/**
 * A transaction.
 *
 * This is the part of the harness that makes the concurrency rules testable.
 *
 * A Convex mutation is a serialisable transaction: the whole handler runs as
 * one atomic step, and if two handlers touch the same documents one of them is
 * re-run against the newer state. Without that, two customers booking the
 * last credit at the same moment would both see it as available, and the pass
 * would be over-allocated — the exact failure the credit engine exists to
 * prevent.
 *
 * So the harness reproduces it:
 *
 *  - a transaction's writes are buffered and applied only when it commits, so
 *    a handler that throws leaves nothing behind;
 *  - a transaction records everything it reads;
 *  - when it tries to commit, it checks whether anything it read has changed
 *    since it started. If so, it is a conflict, and the caller runs it again.
 */
export class TestTransaction implements DocumentSource {
  /** The changes this transaction wants to make. */
  readonly pending = new Map<string, PendingWrite>();

  /** The documents this transaction has read. */
  private readonly reads = new Set<string>();

  /** The tables this transaction has scanned. */
  private readonly scannedTables = new Set<string>();

  /** The store this transaction reads from. */
  private readonly store: ConvexTestStore;

  /** The store version this transaction started at. */
  private readonly startVersion: number;

  constructor(store: ConvexTestStore, startVersion: number) {
    this.store = store;
    this.startVersion = startVersion;
  }

  /**
   * Read a document.
   *
   * A transaction sees its own writes, and never sees another transaction's
   * uncommitted ones.
   */
  read(id: string): StoredDocument | null {
    this.reads.add(id);

    const pending = this.pending.get(id);
    if (pending) {
      return pending.kind === 'put' ? clone(pending.document!) : null;
    }

    const document = this.store.get(id);
    return document ? clone(document) : null;
  }

  /** Every document in a table, as this transaction sees it. */
  all(table: string): StoredDocument[] {
    this.scannedTables.add(table);

    const result: StoredDocument[] = [];

    for (const document of this.store.all(table)) {
      this.reads.add(document._id);

      const pending = this.pending.get(document._id);

      // A document this transaction deleted is already gone, so it does not
      // appear in a scan — exactly as it would not in the database.
      if (pending?.kind === 'delete') continue;

      result.push(pending ? clone(pending.document!) : clone(document));
    }

    return result;
  }

  /** Insert a document. */
  insert(table: string, document: Record<string, unknown>): string {
    validateDocument(table, document);

    const { id, creationTime } = this.store.reserveId(table);

    this.pending.set(id, {
      kind: 'put',
      document: { _id: id, _creationTime: creationTime, ...document },
    });

    return id;
  }

  /** Change a document. */
  patch(id: string, patch: Record<string, unknown>): void {
    const existing = this.read(id);
    if (!existing) throw new Error(`No document with id "${id}"`);

    const updated = { ...existing };

    for (const [key, value] of Object.entries(patch)) {
      // Convex removes a field when it is patched with `undefined`.
      if (value === undefined) {
        delete updated[key];
      } else {
        updated[key] = value;
      }
    }

    validateDocument(existing._id.split('|')[0] as string, updated);
    this.pending.set(id, { kind: 'put', document: updated });
  }

  /** Remove a document. */
  remove(id: string): void {
    this.read(id);
    this.pending.set(id, { kind: 'delete' });
  }

  /**
   * Whether something this transaction read has changed since it started.
   *
   * A document that was written counts as changed, and so does a document that
   * appeared in a table the transaction scanned — the same way a new row in a
   * scanned range conflicts with a transaction that read that range.
   */
  hasConflict(): boolean {
    for (const id of this.reads) {
      const writtenAt = this.store.versionOf(id);
      if (writtenAt !== undefined && writtenAt > this.startVersion) return true;
    }

    for (const table of this.scannedTables) {
      if (this.store.tableWrittenSince(table, this.startVersion)) return true;
    }

    return false;
  }
}

/** Copy a document, so a caller cannot change the store by accident. */
function clone(document: StoredDocument): StoredDocument {
  return structuredClone(document);
}

/* -------------------------------------------------------------------------- */
/* The query builder                                                           */
/* -------------------------------------------------------------------------- */

/** A range over the index key of a document. */
interface IndexRange {
  /** The equality constraints, keyed by field name. */
  equals: Map<string, unknown>;
  /** The inequality constraint on the last indexed field, if any. */
  bound?: { field: string; operator: 'gt' | 'gte' | 'lt' | 'lte'; value: unknown };
}

/** The builder handed to a `withIndex` callback. */
class IndexRangeBuilder {
  private readonly range: IndexRange;

  constructor(range: IndexRange) {
    this.range = range;
  }

  eq(field: string, value: unknown): this {
    this.range.equals.set(field, value);
    return this;
  }

  gt(field: string, value: unknown): this {
    this.range.bound = { field, operator: 'gt', value };
    return this;
  }

  gte(field: string, value: unknown): this {
    this.range.bound = { field, operator: 'gte', value };
    return this;
  }

  lt(field: string, value: unknown): this {
    this.range.bound = { field, operator: 'lt', value };
    return this;
  }

  lte(field: string, value: unknown): this {
    this.range.bound = { field, operator: 'lte', value };
    return this;
  }
}

/** The query builder handed to `ctx.db.query(...)`. */
class TestQuery {
  private readonly source: DocumentSource;

  private readonly table: string;

  private readonly documents: StoredDocument[];

  /**
   * The fields the scan is ordered by.
   *
   * Convex reads an index in the order the index declares, and breaks a tie on
   * the creation time. Recording the fields here lets `order()` reproduce that,
   * so a test sees the same order a deployment would.
   */
  private readonly orderFields: string[];

  constructor(
    source: DocumentSource,
    table: string,
    documents?: StoredDocument[],
    orderFields: string[] = [],
  ) {
    this.source = source;
    this.table = table;
    this.documents = documents ?? [];
    this.orderFields = orderFields;
  }

  /**
   * Scan an index.
   *
   * The index must be declared by the schema — an unknown index is an error,
   * exactly as it would be against a real deployment.
   *
   * The build callback is optional, as it is in Convex: `withIndex('by_rank')`
   * scans the whole index in order, and `withIndex('by_agency', (q) =>
   * q.eq('agencyId', id))` narrows it.
   */
  withIndex(name: string, build?: (builder: IndexRangeBuilder) => unknown): TestQuery {
    const fields = indexesOf(this.table)[name];
    if (!fields) {
      throw new Error(`Table "${this.table}" has no index named "${name}"`);
    }

    const range: IndexRange = { equals: new Map() };
    if (build) build(new IndexRangeBuilder(range));

    // Every equality must sit on an indexed field.
    for (const field of range.equals.keys()) {
      if (!fields.includes(field)) {
        throw new Error(`Index "${name}" on "${this.table}" does not cover "${field}"`);
      }
    }

    const bound = range.bound;
    if (bound && !fields.includes(bound.field)) {
      throw new Error(`Index "${name}" on "${this.table}" does not cover "${bound.field}"`);
    }

    // The equality prefix has to be contiguous from the front of the index.
    const prefix: Array<[string, unknown]> = [];
    for (const field of fields) {
      if (!range.equals.has(field)) break;
      prefix.push([field, range.equals.get(field)]);
    }

    const documents = this.source.all(this.table).filter((document) => {
      for (const [field, value] of prefix) {
        if (document[field] !== value) return false;
      }

      if (bound) {
        const actual = document[bound.field];
        if (typeof actual !== 'number') return false;

        const limit = bound.value as number;

        if (bound.operator === 'gt' && !(actual > limit)) return false;
        if (bound.operator === 'gte' && !(actual >= limit)) return false;
        if (bound.operator === 'lt' && !(actual < limit)) return false;
        if (bound.operator === 'lte' && !(actual <= limit)) return false;
      }

      return true;
    });

    return new TestQuery(this.source, this.table, documents, fields);
  }

  /**
   * Read the scan in the other direction.
   *
   * Convex reads an index in the order it declares, so `order('desc')` reverses
   * the whole scan rather than sorting a list afterwards. The tie-break is the
   * creation time, which is what makes two rows written in the same
   * millisecond come back in a stable order.
   */
  order(direction: 'asc' | 'desc'): TestQuery {
    const fields = [...this.orderFields, '_creationTime'];

    const sorted = [...this.documents].sort((left, right) => {
      for (const field of fields) {
        const a = left[field] as number | string | undefined;
        const b = right[field] as number | string | undefined;

        if (a === b) continue;

        const comparison = a === undefined ? -1 : b === undefined ? 1 : a < b ? -1 : 1;
        return direction === 'asc' ? comparison : -comparison;
      }

      return 0;
    });

    return new TestQuery(this.source, this.table, sorted, this.orderFields);
  }

  /**
   * Take the first few documents of the scan.
   *
   * Convex has this on every query, and it is how a sweep bounds the work it
   * does. It returns a promise there, and it does here, so that the code under
   * test is written the way it would be written against a real deployment.
   */
  async take(count: number): Promise<StoredDocument[]> {
    return this.documents.slice(0, count);
  }

  async collect(): Promise<StoredDocument[]> {
    return this.documents;
  }

  async first(): Promise<StoredDocument | null> {
    return this.documents[0] ?? null;
  }

  async unique(): Promise<StoredDocument | null> {
    if (this.documents.length > 1) {
      throw new Error(`Expected at most one document in "${this.table}"`);
    }
    return this.documents[0] ?? null;
  }

  async paginate(options: { numItems: number; cursor?: string }): Promise<{
    page: StoredDocument[];
    isDone: boolean;
    continueCursor: string;
  }> {
    const offset = options.cursor ? Number.parseInt(options.cursor, 10) : 0;
    const page = this.documents.slice(offset, offset + options.numItems);
    const nextOffset = offset + page.length;

    return {
      page,
      isDone: nextOffset >= this.documents.length,
      continueCursor: String(nextOffset),
    };
  }
}

/* -------------------------------------------------------------------------- */
/* The context                                                                 */
/* -------------------------------------------------------------------------- */

/** The `ctx` a Convex function receives. */
export interface TestContext {
  /** The store the context reads from and writes to. */
  store: ConvexTestStore;
  db: {
    query: (table: string) => TestQuery;
    get: (id: string) => Promise<StoredDocument | null>;
    insert: (table: string, document: Record<string, unknown>) => Promise<string>;
    patch: (id: string, patch: Record<string, unknown>) => Promise<void>;
    delete: (id: string) => Promise<void>;
  };
  auth: {
    getUserIdentity: () => Promise<{
      subject: string;
      email?: string;
      mfaVerified?: boolean;
    } | null>;
  };
  storage: {
    generateUploadUrl: () => Promise<string>;
    getUrl: (storageId: string) => Promise<string | null>;
    getMetadata: (storageId: string) => Promise<{ contentType: string; size: number } | null>;
    delete: (storageId: string) => Promise<void>;
  };
  /**
   * Call an internal query, the way an action reaches the database.
   *
   * The reference is the one the function itself holds, so the name is all
   * the harness needs to find the function.
   */
  runQuery?: (reference: unknown, args?: Record<string, unknown>) => Promise<unknown>;
  /** Call an internal mutation, the way an action writes to the database. */
  runMutation?: (reference: unknown, args?: Record<string, unknown>) => Promise<unknown>;
}
/**
 * Build a context backed by the given store.
 *
 * The returned context is the same object every call sees, so a test can
 * change the signed-in identity between calls.
 *
 * This context writes straight through to the store. It is the one a test
 * uses to set the world up; the context a *function* sees is transactional
 * and is built by `invoke`.
 */
export function createTestContext(store: ConvexTestStore): TestContext {
  const context: TestContext = {
    store,
    db: {
      // A query with no index scan returns the whole table, exactly as it
      // does against a real deployment. Getting this wrong would let a
      // function hide a leak behind an empty result in the tests while
      // returning real data in production.
      query: (table: string) => new TestQuery(store, table, store.all(table)),
      get: async (id: string) => store.get(id),
      insert: async (table: string, document: Record<string, unknown>) =>
        store.insert(table as TableName, document),
      patch: async (id: string, patch: Record<string, unknown>) => {
        store.patch(id, patch);
      },
      delete: async (id: string) => {
        store.remove(id);
      },
    },
    auth: {
      getUserIdentity: async () => store.identity,
    },
    storage: {
      generateUploadUrl: () => store.generateUploadUrl(),
      getUrl: (storageId: string) => store.getUrl(storageId),
      getMetadata: async (storageId: string) => store.storageMetadata.get(storageId) ?? null,
      delete: async (storageId: string) => {
        store.storage.delete(storageId);
        store.storageMetadata.delete(storageId);
      },
    },
  };

  return context;
}

/**
 * Build the context a function runs inside a transaction.
 *
 * The reads and writes go through the transaction rather than the store, so
 * the function sees its own changes, never another transaction's, and leaves
 * nothing behind if it throws.
 */
function createTransactionContext(ctx: TestContext, transaction: TestTransaction): TestContext {
  const context: TestContext = {
    store: ctx.store,
    db: {
      query: (table: string) => new TestQuery(transaction, table, transaction.all(table)),
      get: async (id: string) => transaction.read(id),
      insert: async (table: string, document: Record<string, unknown>) =>
        transaction.insert(table, document),
      patch: async (id: string, patch: Record<string, unknown>) => {
        transaction.patch(id, patch);
      },
      delete: async (id: string) => {
        transaction.remove(id);
      },
    },
    auth: ctx.auth,
    storage: ctx.storage,
  };

  // An action cannot read or write the database itself, so it reaches the
  // database through `ctx.runQuery` and `ctx.runMutation`. Those calls land
  // on an internal function, which is one the browser cannot call.
  context.runQuery = async (reference, args) => runInternal(ctx, context, reference, args);
  context.runMutation = async (reference, args) => runInternal(ctx, context, reference, args);

  return context;
}

/**
 * Run an internal function on behalf of an action.
 *
 * The function is looked up by name in the store's registry, its arguments are
 * validated against its own validator, and it runs in the caller's transaction
 * so that what it writes and what the caller reads are the same state.
 */
async function runInternal(
  store: TestContext,
  context: TestContext,
  reference: unknown,
  args: Record<string, unknown> | undefined,
): Promise<unknown> {
  const name = getFunctionName(reference as never);
  const fn = store.store.internal.get(name);

  if (!fn) {
    throw new Error(`No internal function named "${name}" has been registered.`);
  }

  const exported = fn.exportArgs();
  if (exported && exported !== '{}') {
    checkValue(args ?? {}, JSON.parse(exported) as ValidatorType, 'args');
  }

  const handler = fn._handler as unknown as (
    ctx: TestContext,
    args: Record<string, unknown>,
  ) => Promise<unknown>;

  return handler(context, args ?? {});
}

/** A fresh store, ready for a test. */
export function createTestStore(): ConvexTestStore {
  return new ConvexTestStore();
}

/* -------------------------------------------------------------------------- */
/* Calling a function                                                          */
/* -------------------------------------------------------------------------- */

/**
 * A registered Convex function, as the function builders produce them.
 *
 * The builders attach the handler so its argument and return types survive,
 * which is what lets the test suite call the functions with the right types.
 */
export interface RegisteredFunction<TArgs, TResult> {
  _handler: (ctx: never, args: TArgs) => Promise<TResult>;
  exportArgs: () => string;
}

/**
 * How many times a transaction may be re-run because of a conflict.
 *
 * Convex re-runs a function that lost a race, and so does this harness. The
 * limit stops a test from spinning forever when two transactions genuinely
 * fight over the same document.
 */
const MAX_TRANSACTION_ATTEMPTS = 8;

/**
 * Call a Convex function the way the runtime would.
 *
 * The arguments are validated against the function's own argument validator
 * first, so a call with a malformed argument fails in the test in the same
 * way it would against a deployment, before the handler ever runs.
 *
 * The handler then runs inside a transaction. If it throws, nothing it wrote
 * is kept. If it succeeds but something it read changed while it was running,
 * the transaction is abandoned and the handler runs again against the newer
 * state — which is how two functions that touch the same document at the same
 * time are kept consistent.
 */
export async function invoke<TArgs, TResult>(
  fn: RegisteredFunction<TArgs, TResult>,
  ctx: TestContext,
  args: TArgs,
): Promise<TResult> {
  const exported = fn.exportArgs();
  if (exported && exported !== '{}') {
    const parsed = JSON.parse(exported) as ValidatorType;
    checkValue(args, parsed, 'args');
  }

  const handler = fn._handler as unknown as (ctx: TestContext, args: TArgs) => Promise<TResult>;

  for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
    const transaction = ctx.store.beginTransaction();
    const transactionContext = createTransactionContext(ctx, transaction);

    // A throw abandons the transaction: the handler's writes are discarded,
    // exactly as Convex abandons a failed mutation.
    const result = await handler(transactionContext, args);

    if (transaction.hasConflict()) {
      continue;
    }

    ctx.store.commit(transaction);
    return result;
  }

  throw new Error(
    'The function could not be committed: it kept conflicting with another transaction.',
  );
}
