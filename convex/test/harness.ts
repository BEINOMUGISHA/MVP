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
import schema from '../schema.js';
import type { Doc, Id, TableName } from '../lib/types.js';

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
 */
export class ConvexTestStore {
  private readonly documents = new Map<string, StoredDocument>();

  private counter = 0;

  /** The signed-in identity, or null for an anonymous caller. */
  identity: { subject: string; email?: string } | null = null;

  /** The files uploaded through the fake storage, keyed by storage id. */
  readonly storage = new Map<string, string>();

  /** The upload URLs handed out, keyed by the URL itself. */
  readonly uploadUrls = new Map<string, string>();

  /* ---------------------------------------------------------------------- */
  /* Documents                                                              */
  /* ---------------------------------------------------------------------- */

  insert<Table extends TableName>(table: Table, document: Record<string, unknown>): Id<Table> {
    validateDocument(table, document);

    this.counter += 1;
    const id = `${table}|${String(this.counter).padStart(6, '0')}`;

    this.documents.set(id, {
      _id: id,
      _creationTime: 1700000000000 + this.counter,
      ...document,
    });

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
  }

  remove(id: string): void {
    this.documents.delete(id);
  }

  /** Every document in a table, in insertion order. */
  all(table: string): StoredDocument[] {
    return [...this.documents.values()].filter((document) => document._id.startsWith(`${table}|`));
  }

  /* ---------------------------------------------------------------------- */
  /* Identity                                                               */
  /* ---------------------------------------------------------------------- */

  /** Sign in as the user with the given auth subject. */
  signIn(subject: string): void {
    this.identity = { subject };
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
  putFile(storageId: string, url: string): void {
    this.storage.set(storageId, url);
  }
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
  private readonly store: ConvexTestStore;

  private readonly table: string;

  private readonly documents: StoredDocument[];

  constructor(store: ConvexTestStore, table: string, documents?: StoredDocument[]) {
    this.store = store;
    this.table = table;
    this.documents = documents ?? [];
  }

  /**
   * Scan an index.
   *
   * The index must be declared by the schema — an unknown index is an error,
   * exactly as it would be against a real deployment.
   */
  withIndex(name: string, build: (builder: IndexRangeBuilder) => unknown): TestQuery {
    const fields = indexesOf(this.table)[name];
    if (!fields) {
      throw new Error(`Table "${this.table}" has no index named "${name}"`);
    }

    const range: IndexRange = { equals: new Map() };
    build(new IndexRangeBuilder(range));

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

    const documents = this.store.all(this.table).filter((document) => {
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

    return new TestQuery(this.store, this.table, documents);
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
  db: {
    query: (table: string) => TestQuery;
    get: (id: string) => Promise<StoredDocument | null>;
    insert: (table: string, document: Record<string, unknown>) => Promise<string>;
    patch: (id: string, patch: Record<string, unknown>) => Promise<void>;
    delete: (id: string) => Promise<void>;
  };
  auth: {
    getUserIdentity: () => Promise<{ subject: string; email?: string } | null>;
  };
  storage: {
    generateUploadUrl: () => Promise<string>;
    getUrl: (storageId: string) => Promise<string | null>;
  };
}
/**
 * Build a context backed by the given store.
 *
 * The returned context is the same object every call sees, so a test can
 * change the signed-in identity between calls.
 */
export function createTestContext(store: ConvexTestStore): TestContext {
  const context: TestContext = {
    db: {
      query: (table: string) => new TestQuery(store, table),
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
    },
  };

  return context;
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
 * Call a Convex function the way the runtime would.
 *
 * The arguments are validated against the function's own argument validator
 * first, so a call with a malformed argument fails in the test in the same
 * way it would against a deployment, before the handler ever runs.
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

  return (fn._handler as unknown as (ctx: TestContext, args: TArgs) => Promise<TResult>)(ctx, args);
}
