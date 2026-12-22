import { Redirect } from 'expo-router';

/** Open the native agency workspace from the web dashboard URL. */
export default function DashboardScreen() {
  return <Redirect href="/workspace" />;
}
