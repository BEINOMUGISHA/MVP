import { Badge } from '@/components/ui/badge';
import type { ViewingStatus } from '@/lib/data/types';

/**
 * The badge for a viewing's state.
 *
 * The colours carry the meaning a customer reads at a glance: green is
 * happening, amber is waiting on somebody, and grey is over.
 */
const STATUS_VARIANT: Record<
  ViewingStatus,
  'default' | 'action' | 'warning' | 'neutral' | 'danger' | 'info'
> = {
  requested: 'warning',
  confirmed: 'action',
  'in-progress': 'default',
  completed: 'neutral',
  cancelled: 'neutral',
  'no-show': 'danger',
  rescheduled: 'info',
};

const STATUS_LABEL: Record<ViewingStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  'in-progress': 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  'no-show': 'No show',
  rescheduled: 'Rescheduled',
};

export interface ViewingStatusBadgeProps {
  status: ViewingStatus;
  className?: string;
}

export function ViewingStatusBadge({ status, className }: ViewingStatusBadgeProps) {
  return (
    <Badge variant={STATUS_VARIANT[status]} size="md" className={className} dot>
      {STATUS_LABEL[status]}
    </Badge>
  );
}
