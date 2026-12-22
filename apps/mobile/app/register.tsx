import { Redirect } from 'expo-router';

/** Keep the web registration URL usable as a native deep link. */
export default function RegisterScreen() {
  return <Redirect href="/sign-up" />;
}
