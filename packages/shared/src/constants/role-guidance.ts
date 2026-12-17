import type { UserRole } from '../types/domain.js';

/** Role-aware first steps, shared by the web and mobile onboarding screens. */
export interface RoleGuidance {
  title: string;
  summary: string;
  firstAction: { label: string; href: string };
  shortcuts: { label: string; href: string }[];
}

const marketplace: RoleGuidance = {
  title: 'Property seeker',
  summary: 'Find homes, save the ones you like and arrange a viewing when you are ready.',
  firstAction: { label: 'Explore properties', href: '/listings' },
  shortcuts: [
    { label: 'Saved properties', href: '/saved' },
    { label: 'Viewings', href: '/viewings' },
    { label: 'Compare homes', href: '/compare' },
  ],
};

/** Guidance follows role destinations and never grants access to a feature. */
export const ROLE_GUIDANCE: Record<UserRole, RoleGuidance> = {
  customer: marketplace,
  buyer: {
    ...marketplace,
    title: 'Buyer',
    summary: 'Discover homes for sale, compare your options and keep your next steps together.',
  },
  'property-seeker': marketplace,
  tenant: {
    title: 'Tenant',
    summary:
      'Your lease, rent and maintenance details appear here after your agency links your tenancy.',
    firstAction: { label: 'Open my tenancy', href: '/account/tenancy' },
    shortcuts: [
      { label: 'My viewings', href: '/viewings' },
      { label: 'My wallet', href: '/wallet' },
      { label: 'Get help', href: '/support' },
    ],
  },
  landlord: {
    title: 'Landlord',
    summary:
      'See properties and income linked to your landlord record by the agency managing them.',
    firstAction: { label: 'Open my properties', href: '/account/landlord' },
    shortcuts: [
      { label: 'Ask for account help', href: '/support' },
      { label: 'My account', href: '/account' },
      { label: 'Notifications', href: '/notifications' },
    ],
  },
  agent: {
    title: 'Agent',
    summary: 'Join your agency to see assigned listings, clients, viewings and follow-ups.',
    firstAction: { label: 'Find your agency', href: '/agencies' },
    shortcuts: [
      { label: 'Agency directory', href: '/agencies' },
      { label: 'My account', href: '/account' },
      { label: 'Get help', href: '/support' },
    ],
  },
  'agency-owner': {
    title: 'Agency owner',
    summary: 'Manage your agency portfolio, team and business activity from the workspace.',
    firstAction: { label: 'Open workspace', href: '/dashboard' },
    shortcuts: [
      { label: 'Properties', href: '/dashboard/properties' },
      { label: 'Team', href: '/dashboard/team' },
      { label: 'Reports', href: '/dashboard/reports' },
    ],
  },
  'agency-admin': {
    title: 'Agency administrator',
    summary: 'Manage your agency’s properties, team and daily operations from the workspace.',
    firstAction: { label: 'Open workspace', href: '/dashboard' },
    shortcuts: [
      { label: 'Properties', href: '/dashboard/properties' },
      { label: 'Team', href: '/dashboard/team' },
      { label: 'Settings', href: '/dashboard/settings' },
    ],
  },
  'agency-manager': {
    title: 'Agency manager',
    summary: 'Coordinate listings and day-to-day work across your agency.',
    firstAction: { label: 'Open workspace', href: '/dashboard' },
    shortcuts: [
      { label: 'Properties', href: '/dashboard/properties' },
      { label: 'Leads', href: '/dashboard/leads' },
      { label: 'Viewings', href: '/dashboard/viewings' },
    ],
  },
  'property-manager': {
    title: 'Property manager',
    summary: 'Look after assigned properties, tenancies and maintenance requests.',
    firstAction: { label: 'Open workspace', href: '/dashboard' },
    shortcuts: [
      { label: 'Properties', href: '/dashboard/properties' },
      { label: 'Tenants', href: '/dashboard/tenants' },
      { label: 'Maintenance', href: '/dashboard/maintenance' },
    ],
  },
  'platform-super-admin': {
    title: 'Platform administrator',
    summary: 'Oversee the marketplace, agencies, users and platform operations.',
    firstAction: { label: 'Open platform overview', href: '/admin' },
    shortcuts: [
      { label: 'Agencies', href: '/admin/agencies' },
      { label: 'Users and roles', href: '/admin/users' },
      { label: 'Audit log', href: '/admin/audit' },
    ],
  },
  'platform-admin': {
    title: 'Platform administrator',
    summary: 'Oversee the marketplace, agencies, users and platform operations.',
    firstAction: { label: 'Open platform overview', href: '/admin' },
    shortcuts: [
      { label: 'Agencies', href: '/admin/agencies' },
      { label: 'Users and roles', href: '/admin/users' },
      { label: 'Audit log', href: '/admin/audit' },
    ],
  },
  'platform-support-admin': {
    title: 'Platform support',
    summary: 'Review support work and the platform records available to your role.',
    firstAction: { label: 'Open support console', href: '/admin' },
    shortcuts: [
      { label: 'Agencies', href: '/admin/agencies' },
      { label: 'Listings', href: '/admin/listings' },
      { label: 'Audit log', href: '/admin/audit' },
    ],
  },
};
