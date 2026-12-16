import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  listDuplicateListingFlags,
  listListingReports,
  listPropertyReviewsForModeration,
} from '@/lib/data/platform-admin-repository';

import {
  decideDuplicateListingFlagAction,
  decideListingReportAction,
  moderatePropertyReviewAction,
  scanDuplicateListingsAction,
} from '../actions';

export const metadata: Metadata = {
  title: 'Trust & reports — Platform administration',
};

interface ListingReportRow {
  id: string;
  propertyId: string;
  category: string;
  description: string;
  status: string;
  createdAt: number;
}

interface ReviewRow {
  id: string;
  propertyId: string;
  rating: number;
  comment?: string;
  createdAt: number;
}

interface DuplicateRow {
  id: string;
  propertyId: string;
  candidatePropertyId: string;
  similarityScore: number;
  signals: string[];
  createdAt: number;
}

export default async function TrustPage() {
  const context = await getPlatformContext();
  const [reports, reviews, duplicates] = await Promise.all([
    listListingReports(),
    listPropertyReviewsForModeration(),
    listDuplicateListingFlags(),
  ]);

  const reportRows = (reports ?? []) as unknown as ListingReportRow[];
  const reviewRows = (reviews ?? []) as unknown as ReviewRow[];
  const duplicateRows = (duplicates ?? []) as unknown as DuplicateRow[];

  return (
    <AdminFrame
      context={context}
      title="Trust & reports"
      subtitle="Moderate customer reports, viewing reviews and duplicate candidates."
    >
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Listing reports</CardTitle>
            <span className="text-[12px] text-ink-500">{reportRows.length} open</span>
          </CardHeader>
          <CardContent>
            {reportRows.length === 0 ? (
              <p className="text-[13px] text-ink-500">No listing reports are waiting.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {reportRows.map((row) => (
                  <form
                    key={row.id}
                    action={decideListingReportAction}
                    className="rounded-xl border border-ink-200 p-4"
                  >
                    <input type="hidden" name="reportId" value={row.id} />
                    <input type="hidden" name="back" value="/admin/trust" />
                    <p className="font-semibold text-ink-900">{row.category.replace('-', ' ')}</p>
                    <p className="mt-1 text-[13px] text-ink-600">{row.description}</p>
                    <input
                      name="resolution"
                      placeholder="Resolution note"
                      className="mt-3 h-9 w-full rounded-lg border border-ink-200 px-3 text-[13px]"
                    />
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="submit"
                        name="status"
                        value="investigating"
                        size="sm"
                        variant="outline"
                      >
                        Investigate
                      </Button>
                      <Button type="submit" name="status" value="resolved" size="sm">
                        Resolve
                      </Button>
                      <Button
                        type="submit"
                        name="status"
                        value="dismissed"
                        size="sm"
                        variant="ghost"
                      >
                        Dismiss
                      </Button>
                    </div>
                  </form>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Property reviews</CardTitle>
          </CardHeader>
          <CardContent>
            {reviewRows.length === 0 ? (
              <p className="text-[13px] text-ink-500">No viewing-derived reviews are waiting.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {reviewRows.map((row) => (
                  <form
                    key={row.id}
                    action={moderatePropertyReviewAction}
                    className="rounded-xl border border-ink-200 p-4"
                  >
                    <input type="hidden" name="reviewId" value={row.id} />
                    <input type="hidden" name="back" value="/admin/trust" />
                    <p className="font-semibold text-ink-900">{row.rating} / 5 stars</p>
                    {row.comment ? (
                      <p className="mt-1 text-[13px] text-ink-600">{row.comment}</p>
                    ) : null}
                    <div className="mt-3 flex gap-2">
                      <Button type="submit" name="decision" value="approved" size="sm">
                        Approve
                      </Button>
                      <Button
                        type="submit"
                        name="decision"
                        value="rejected"
                        size="sm"
                        variant="outline"
                      >
                        Reject
                      </Button>
                    </div>
                  </form>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Duplicate candidates</CardTitle>
            <form action={scanDuplicateListingsAction}>
              <input type="hidden" name="back" value="/admin/trust" />
              <Button type="submit" size="sm" variant="outline">
                Run scan
              </Button>
            </form>
          </CardHeader>
          <CardContent>
            {duplicateRows.length === 0 ? (
              <p className="text-[13px] text-ink-500">No duplicate candidates are waiting.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {duplicateRows.map((row) => (
                  <form
                    key={row.id}
                    action={decideDuplicateListingFlagAction}
                    className="rounded-xl border border-ink-200 p-4"
                  >
                    <input type="hidden" name="flagId" value={row.id} />
                    <input type="hidden" name="back" value="/admin/trust" />
                    <p className="font-semibold text-ink-900">Similarity {row.similarityScore}%</p>
                    <p className="mt-1 text-[12px] text-ink-500">{row.signals.join(' · ')}</p>
                    <input
                      name="resolution"
                      placeholder="Resolution note"
                      className="mt-3 h-9 w-full rounded-lg border border-ink-200 px-3 text-[13px]"
                    />
                    <div className="mt-3 flex gap-2">
                      <Button type="submit" name="status" value="confirmed" size="sm">
                        Confirm duplicate
                      </Button>
                      <Button
                        type="submit"
                        name="status"
                        value="dismissed"
                        size="sm"
                        variant="ghost"
                      >
                        Dismiss
                      </Button>
                    </div>
                  </form>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminFrame>
  );
}
