import { Redirect, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';

const DASHBOARD_ROUTES: Record<string, Href> = {
  agents: '/workspace/team',
  ai: '/assistant',
  approvals: '/workspace/approvals',
  automation: '/workspace/automation',
  commissions: '/workspace/commissions',
  'commissions/rules': '/workspace/commission-rules',
  customers: '/workspace/customers',
  enquiries: '/workspace/enquiries',
  financials: '/workspace/financials',
  landlords: '/workspace/landlords',
  leads: '/workspace/leads',
  leases: '/workspace/leases',
  maintenance: '/workspace/maintenance',
  payments: '/workspace/payments',
  properties: '/workspace/properties',
  'properties/new': '/workspace/properties/new',
  rent: '/workspace/rent',
  reports: '/workspace/reports',
  settings: '/workspace/settings',
  subscription: '/workspace/subscription',
  team: '/workspace/team',
  tenants: '/workspace/tenants',
  transactions: '/workspace/transactions',
  'viewing-passes': '/workspace/viewing-passes',
  viewings: '/workspace/diary',
  workspace: '/workspace',
};

/** Keep the web dashboard's canonical links usable in the native workspace. */
export default function DashboardRouteAlias() {
  const { path } = useLocalSearchParams<{ path?: string[] }>();
  const segments = Array.isArray(path) ? path : path ? [path] : [];
  const route = segments.join('/');

  if (segments[0] === 'transactions' && segments[1] && segments.length === 2) {
    return (
      <Redirect href={{ pathname: '/workspace/transactions/[id]', params: { id: segments[1] } }} />
    );
  }

  if (segments[0] === 'enquiries' && segments[1] && segments.length === 2) {
    return (
      <Redirect href={{ pathname: '/workspace/enquiries/[id]', params: { id: segments[1] } }} />
    );
  }

  if (segments[0] === 'properties' && segments[1] && segments[2] === 'edit') {
    return (
      <Redirect
        href={{ pathname: '/workspace/properties/[id]/edit', params: { id: segments[1] } }}
      />
    );
  }

  if (segments[0] === 'viewings' && segments[1]) {
    return (
      <Redirect href={{ pathname: '/workspace/viewings/[id]', params: { id: segments[1] } }} />
    );
  }

  if (segments[0] === 'agents' && segments[1]) {
    return <Redirect href={{ pathname: '/workspace/agents/[id]', params: { id: segments[1] } }} />;
  }

  return <Redirect href={DASHBOARD_ROUTES[route] ?? '/workspace'} />;
}
