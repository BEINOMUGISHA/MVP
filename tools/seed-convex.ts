/**
 * Write the demo marketplace into a Convex deployment.
 *
 * The public site ships with development fixtures so it can be built and
 * reviewed before a backend exists. This script reads those same fixtures and
 * writes them into the Convex database through the `seed:seedDemoData`
 * mutation, which is the only path into the tables that the seed owns.
 *
 * Usage:
 *   SEED_TOKEN=<token> pnpm seed:convex
 *   SEED_TOKEN=<token> pnpm seed:convex --replace
 *
 * The deployment URL is read from the root `.env.local` that `convex dev`
 * writes, or from `CONVEX_URL` / `NEXT_PUBLIC_CONVEX_URL` when they are set.
 * The token must match the `SEED_TOKEN` environment variable on the
 * deployment — that is what keeps the mutation closed to the public.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ConvexHttpClient } from 'convex/browser';

import {
  SAMPLE_AGENCIES,
  SAMPLE_AGENTS,
  SAMPLE_LISTINGS_VIEW,
} from '../apps/web/src/lib/data/sample-data.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');

/**
 * Read a `KEY=value` file into an object.
 *
 * The repo has no dotenv dependency and does not need one: the files involved
 * are the ones the Convex CLI writes, which are plain `KEY=value` lines.
 */
function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};

  const values: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    values[key] = value;
  }
  return values;
}

/** Environment files the script looks in, in order of precedence. */
function collectEnvironment(): Record<string, string> {
  const files = [
    readEnvFile(resolve(repoRoot, '.env.local')),
    readEnvFile(resolve(repoRoot, 'convex', '.env.local')),
    readEnvFile(resolve(repoRoot, 'apps', 'web', '.env.local')),
  ];

  const merged: Record<string, string> = {};
  for (const file of files) Object.assign(merged, file);

  // The real environment always wins over the files.
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) merged[key] = value;
  }

  return merged;
}

const env = collectEnvironment();

const deploymentUrl = env.CONVEX_URL ?? env.NEXT_PUBLIC_CONVEX_URL;
const token = env.SEED_TOKEN;

if (!deploymentUrl) {
  console.error('No Convex deployment URL found. Run `pnpm convex:dev` first, or set CONVEX_URL.');
  process.exit(1);
}

if (!token) {
  console.error(
    'No seed token found. Set SEED_TOKEN to the same value as the SEED_TOKEN environment variable on the deployment.',
  );
  process.exit(1);
}

const replace = process.argv.includes('--replace');

/**
 * Build the payload the seed mutation expects.
 *
 * The mutation links records together by key rather than by id, because the
 * ids only exist once the documents are written. Each fixture listing carries
 * its agency and agent as nested summaries, which is what the links are taken
 * from.
 */
const payload = {
  agencies: SAMPLE_AGENCIES.map((agency) => ({
    key: agency.id,
    name: agency.name,
    slug: agency.slug,
    description: agency.description,
    logoUrl: agency.logoUrl,
    coverUrl: agency.coverUrl,
    contactEmail: agency.contactEmail,
    contactPhone: agency.contactPhone,
    address: agency.address,
    district: agency.district,
    isVerified: agency.isVerified,
    commissionRate: agency.commissionRate,
    createdAt: agency.createdAt,
    updatedAt: agency.updatedAt,
  })),

  agents: SAMPLE_AGENTS.map((agent) => ({
    key: agent.id,
    agencyKey: agent.agencyId,
    name: agent.name,
    email: agent.email,
    phone: agent.phone,
    slug: agent.slug,
    title: agent.title,
    bio: agent.bio,
    specialisations: agent.specialisations,
    avatarUrl: agent.avatarUrl,
    isVerified: agent.isVerified,
    createdAt: agent.createdAt,
  })),

  properties: SAMPLE_LISTINGS_VIEW.map((listing) => ({
    key: listing.id,
    agencyKey: listing.agency?.id ?? '',
    agentKey: listing.agent?.id ?? '',
    title: listing.title,
    slug: listing.slug,
    reference: listing.reference,
    description: listing.description,
    propertyType: listing.propertyType,
    transactionType: listing.transactionType,
    status: 'published',
    price: listing.price,
    rentAmount: listing.rentAmount,
    currency: listing.currency,
    paymentPeriod: listing.paymentPeriod,
    negotiability: listing.negotiability,
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    sizeSqm: listing.sizeSqm,
    plotSizeSqm: listing.plotSizeSqm,
    parkingSpaces: listing.parkingSpaces,
    furnishing: listing.furnishing,
    district: listing.district,
    city: listing.city,
    area: listing.area,
    address: listing.address,
    latitude: listing.latitude,
    longitude: listing.longitude,
    availabilityStatus: listing.availabilityStatus,
    availableFrom: listing.availableFrom,
    landlord: listing.landlord,
    amenities: listing.amenities,
    imageUrls: listing.imageUrls,
    videoUrls: listing.videoUrls,
    viewCount: listing.viewCount,
    inquiryCount: listing.inquiryCount,
    favoriteCount: listing.favoriteCount,
    isFeatured: listing.isFeatured,
    isVerified: listing.isVerified,
    verificationStatus: listing.verificationStatus,
    isArchived: listing.isArchived,
    publishedAt: listing.publishedAt,
    expiresAt: listing.expiresAt,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt,
  })),
};

console.log(
  `Seeding ${deploymentUrl} with ${payload.agencies.length} agencies, ` +
    `${payload.agents.length} agents and ${payload.properties.length} listings` +
    `${replace ? ' (replace)' : ''}...`,
);

const client = new ConvexHttpClient(deploymentUrl, { logger: false });

try {
  const result = await client.mutation('seed:seedDemoData', { token, payload, replace });
  console.log('Seed complete:', result);
} catch (error) {
  console.error('Seed failed:', error instanceof Error ? error.message : error);
  process.exit(1);
}
