import { Redirect } from 'expo-router';

/** The web account URL opens the native profile and account hub. */
export default function AccountScreen() {
  return <Redirect href="/(tabs)/profile" />;
}
