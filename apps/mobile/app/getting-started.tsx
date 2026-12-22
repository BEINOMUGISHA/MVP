import { Redirect } from 'expo-router';

/** Keep the web guide URL mapped to the native getting-started guide. */
export default function GettingStartedScreen() {
  return <Redirect href="/guide" />;
}
