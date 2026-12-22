import { Redirect, useLocalSearchParams } from 'expo-router';

/** Preserve the shared web access URL and optional booking code in the app. */
export default function ViewingAccessAliasScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();

  return <Redirect href={code ? { pathname: '/viewing-pass', params: { code } } : '/viewing-pass'} />;
}
