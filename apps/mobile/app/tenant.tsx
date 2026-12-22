import { Redirect } from 'expo-router';

/** The public tenant entry maps to the native tenancy dashboard. */
export default function TenantScreen() {
  return <Redirect href="/tenancy" />;
}
