import { Redirect } from 'expo-router';

/** Keep the web sign-in URL usable as a native deep link. */
export default function LoginScreen() {
  return <Redirect href="/sign-in" />;
}
