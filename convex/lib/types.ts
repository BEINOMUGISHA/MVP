/**
 * Typed Convex context and function builders.
 *
 * Convex normally generates `_generated/server.ts` and `_generated/dataModel.ts`
 * from the deployed schema. That module is produced by `convex dev`, which
 * needs a live deployment — so the backend would not type-check on a fresh
 * clone.
 *
 * This module reproduces the same typing without codegen: the data model is
 * derived from `schema.ts` at compile time, and the generic function builders
 * are narrowed to it. The result behaves identically to the generated module
 * and can be swapped for it later without changing any function body.
 */
import type {
  ActionBuilder,
  DataModelFromSchemaDefinition,
  DocumentByName,
  GenericActionCtx,
  GenericMutationCtx,
  GenericQueryCtx,
  MutationBuilder,
  QueryBuilder,
  TableNamesInDataModel,
} from 'convex/server';
import { actionGeneric, mutationGeneric, queryGeneric } from 'convex/server';

import type schema from '../schema.js';

/** The data model derived from `convex/schema.ts`. */
export type DataModel = DataModelFromSchemaDefinition<typeof schema>;

/** Every table name in the schema. */
export type TableName = TableNamesInDataModel<DataModel>;

/** A document of a given table, including `_id` and `_creationTime`. */
export type Doc<Table extends TableName> = DocumentByName<DataModel, Table>;

/** The document id type of a given table. */
export type Id<Table extends TableName> = Doc<Table>['_id'];

export type QueryCtx = GenericQueryCtx<DataModel>;
export type MutationCtx = GenericMutationCtx<DataModel>;
export type ActionCtx = GenericActionCtx<DataModel>;

/** Either a query or a mutation context. */
export type Ctx = QueryCtx | MutationCtx;

/**
 * Narrow a validated string to a document id.
 *
 * The shared Zod schemas type ids as plain strings, because the same schemas
 * run on the client where a Convex id type does not exist. This helper keeps
 * the narrowing explicit at the point where the value reaches Convex.
 */
export function asId<Table extends TableName>(value: string): Id<Table> {
  return value as Id<Table>;
}

/**
 * Public function builders, narrowed to this project's data model.
 *
 * `queryGeneric` and `mutationGeneric` are untyped by design — the generated
 * module narrows them the same way.
 */
export const query = queryGeneric as QueryBuilder<DataModel, 'public'>;
export const mutation = mutationGeneric as MutationBuilder<DataModel, 'public'>;
export const action = actionGeneric as ActionBuilder<DataModel, 'public'>;
