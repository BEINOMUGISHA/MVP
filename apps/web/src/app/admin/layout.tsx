import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Platform administration — WEB INFO-NET',
  description: 'The platform’s own view of the agencies that subscribe.',
};

/**
 * The platform administrator's area.
 *
 * It is a separate area from the agency dashboard on purpose: the agency
 * dashboard is one agency's workspace, and this is the platform's own view of
 * every agency that subscribes.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
