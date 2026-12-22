import { Redirect } from 'expo-router';

/** Keep the web password reset URL usable as a native deep link. */
export default function ResetPasswordScreen() {
  return <Redirect href="/forgot-password" />;
}
