import { Badge } from '@/components/ui/badge';
import { presentStatus, statusBadgeVariant, type StatusTone } from '@/lib/dashboard';

/**
 * A status badge, so every panel words a status the same way.
 *
 * The wording and the colour both come from one place, so a status reads the
 * same in the agency's panel as it does in the agent's — a reader who has
 * learned what "awaiting approval" looks like does not have to learn it
 * again in the next table.
 *
 * A vocabulary the shared wording does not know can bring its own label and
 * tone, rather than being spelled out a second time.
 */
export function StatusBadge({
  status,
  label,
  tone,
}: {
  status: string;
  /** A wording of its own, for a status the shared wording does not cover. */
  label?: string;
  /** A tone of its own, for a status the shared wording does not cover. */
  tone?: StatusTone;
}) {
  const presentation = presentStatus(status);

  return (
    <Badge variant={statusBadgeVariant(tone ?? presentation.tone)} size="sm" dot>
      {label ?? presentation.label}
    </Badge>
  );
}
