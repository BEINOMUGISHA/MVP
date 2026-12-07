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
  ArgsArrayForOptionalValidator,
  ArgsArrayToObject,
  DataModelFromSchemaDefinition,
  DefaultArgsForOptionalValidator,
  DocumentByName,
  GenericActionCtx,
  GenericMutationCtx,
  GenericQueryCtx,
  MutationBuilder,
  QueryBuilder,
  ReturnValueForOptionalValidator,
  TableNamesInDataModel,
} from 'convex/server';
import {
  actionGeneric,
  internalMutationGeneric,
  internalQueryGeneric,
  mutationGeneric,
  queryGeneric,
} from 'convex/server';
import type { PropertyValidators, Validator } from 'convex/values';

import type schema from '../schema.js';

/** The data model derived from `convex/schema.ts`. */
export type DataModel = DataModelFromSchemaDefinition<typeof schema>;

/** Every table name in the schema. */
export type TableName = TableNamesInDataModel<DataModel>;

/** A document of a given table, including `_id` and `_creationTime`. */
export type Doc<Table extends TableName> = DocumentByName<DataModel, Table>;

/**
 * The document id type of a given table.
 *
 * This is written the same way Convex writes it — a string carrying the table
 * it points at — rather than as `Doc<Table>['_id']`.
 *
 * The two are structurally identical, but they are not equally cheap for the
 * compiler. `Doc<Table>['_id']` can only be resolved by expanding the
 * document type of *every* table in the schema, and inferring the table from
 * an id written that way needs that whole expansion. Spelled out directly, the
 * table name is a plain property of the id, so TypeScript infers it from the
 * discriminant alone.
 */
export type Id<Table extends TableName> = string & { __tableName: Table };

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
 * A registered Convex function with its handler still attached.
 *
 * Convex's own `RegisteredQuery` and `RegisteredMutation` types erase the
 * argument and return types into phantom markers, which leaves the function
 * impossible to call from the test suite with the right types. Attaching the
 * handler keeps them, so a function can be driven directly — the same way the
 * runtime drives it — without reaching into untyped internals.
 */
export interface RegisteredWithHandler<Args, Returns> {
  _handler: (ctx: never, args: Args) => Promise<Returns>;
  /** The argument validator, as JSON schema. */
  exportArgs: () => string;
}

/**
 * A query builder that keeps the types of the function it registers.
 *
 * The signature mirrors Convex's own builder exactly, so the argument types
 * the backend sees today are unchanged. The `any` in the constraints is
 * Convex's own — `ReturnValueForOptionalValidator` resolves to it when no
 * return validator is given — and narrowing it here would change how the
 * builder infers.
 */
export interface TypedQueryBuilder {
  <
    /* eslint-disable @typescript-eslint/no-explicit-any -- mirrors Convex's own builder signature */
    ArgsValidator extends PropertyValidators | Validator<any, 'required', any> | void,
    ReturnsValidator extends PropertyValidators | Validator<any, 'required', any> | void,
    ReturnValue extends ReturnValueForOptionalValidator<ReturnsValidator> = any,
    /* eslint-enable @typescript-eslint/no-explicit-any */
    OneOrZeroArgs extends ArgsArrayForOptionalValidator<ArgsValidator> =
      DefaultArgsForOptionalValidator<ArgsValidator>,
  >(
    query:
      | {
          args?: ArgsValidator;
          returns?: ReturnsValidator;
          handler: (ctx: QueryCtx, ...args: OneOrZeroArgs) => ReturnValue;
        }
      | {
          (ctx: QueryCtx, ...args: OneOrZeroArgs): ReturnValue;
        },
  ): RegisteredWithHandler<ArgsArrayToObject<OneOrZeroArgs>, Awaited<ReturnValue>>;
}

/**
 * A mutation builder that keeps the types of the function it registers.
 */
export interface TypedMutationBuilder {
  <
    /* eslint-disable @typescript-eslint/no-explicit-any -- mirrors Convex's own builder signature */
    ArgsValidator extends PropertyValidators | Validator<any, 'required', any> | void,
    ReturnsValidator extends PropertyValidators | Validator<any, 'required', any> | void,
    ReturnValue extends ReturnValueForOptionalValidator<ReturnsValidator> = any,
    /* eslint-enable @typescript-eslint/no-explicit-any */
    OneOrZeroArgs extends ArgsArrayForOptionalValidator<ArgsValidator> =
      DefaultArgsForOptionalValidator<ArgsValidator>,
  >(
    mutation:
      | {
          args?: ArgsValidator;
          returns?: ReturnsValidator;
          handler: (ctx: MutationCtx, ...args: OneOrZeroArgs) => ReturnValue;
        }
      | {
          (ctx: MutationCtx, ...args: OneOrZeroArgs): ReturnValue;
        },
  ): RegisteredWithHandler<ArgsArrayToObject<OneOrZeroArgs>, Awaited<ReturnValue>>;
}

/**
 * An action builder that keeps the types of the function it registers.
 */
export interface TypedActionBuilder {
  <
    /* eslint-disable @typescript-eslint/no-explicit-any -- mirrors Convex's own builder signature */
    ArgsValidator extends PropertyValidators | Validator<any, 'required', any> | void,
    ReturnsValidator extends PropertyValidators | Validator<any, 'required', any> | void,
    ReturnValue extends ReturnValueForOptionalValidator<ReturnsValidator> = any,
    /* eslint-enable @typescript-eslint/no-explicit-any */
    OneOrZeroArgs extends ArgsArrayForOptionalValidator<ArgsValidator> =
      DefaultArgsForOptionalValidator<ArgsValidator>,
  >(
    action:
      | {
          args?: ArgsValidator;
          returns?: ReturnsValidator;
          handler: (ctx: ActionCtx, ...args: OneOrZeroArgs) => ReturnValue;
        }
      | {
          (ctx: ActionCtx, ...args: OneOrZeroArgs): ReturnValue;
        },
  ): RegisteredWithHandler<ArgsArrayToObject<OneOrZeroArgs>, Awaited<ReturnValue>>;
}

/**
 * Public function builders, narrowed to this project's data model.
 *
 * `queryGeneric` and `mutationGeneric` are untyped by design — the generated
 * module narrows them the same way.
 */
export const query = queryGeneric as unknown as TypedQueryBuilder;
export const mutation = mutationGeneric as unknown as TypedMutationBuilder;
export const action = actionGeneric as unknown as TypedActionBuilder;

/**
 * Internal function builders, narrowed to this project's data model.
 *
 * An internal function cannot be called from a browser. It exists for the
 * functions that are: an action cannot read or write the database, so the parts
 * of it that need the database live in an internal function and are reached
 * through `ctx.runQuery` and `ctx.runMutation`.
 */
export const internalQuery = internalQueryGeneric as unknown as TypedQueryBuilder;
export const internalMutation = internalMutationGeneric as unknown as TypedMutationBuilder;

// The original builders are kept for the cases where the generated types are
// needed — a function that is only ever called by the runtime.
export type { ActionBuilder, MutationBuilder, QueryBuilder };
