import { Redirect } from 'expo-router';

/** The website's messages entry point is the notification centre. */
export default function MessagesScreen() {
  return <Redirect href="/notifications" />;
}
