import type { Metadata } from 'next';
import Link from 'next/link';
import { Scale } from 'lucide-react';

import { getComparison } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Compare properties',
  description:
    'Put two to four properties side by side and see how the price, the size, the location and the fittings compare.',
  alternates: { canonical: '/compare' },
};

/**
 * The comparison page.
 *
 * The table is built by the shared comparison rule, so the rows and the
 * verdicts are the same whether the comparison is rendered here or on the
 * mobile app.
 */
export default async function ComparePage() {
  const comparison = await getComparison();

  if (comparison.properties.length === 0) {
    return (
      <div className="container-page py-16">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <Scale className="size-6" aria-hidden />
          </span>
          <h1 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
            Nothing to compare yet
          </h1>
          <p className="text-body text-ink-500">
            Add two or four properties to your comparison and they will appear here, side by side.
          </p>
          <Link
            href="/listings"
            className="rounded-lg bg-emerald-800 px-5 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-900"
          >
            Browse properties
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">Comparison</p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Comparing {comparison.properties.length} properties
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          The rows that agree are marked. Everything else is where the properties differ.
        </p>
      </header>

      <div className="overflow-x-auto rounded-2xl border border-ink-200/80 bg-white">
        <table className="w-full min-w-[42rem] border-collapse text-left">
          <caption className="sr-only">Property comparison</caption>
          <thead>
            <tr className="border-b border-ink-200/80">
              <th scope="col" className="w-44 px-5 py-4 text-[12px] font-semibold text-ink-500">
                Property
              </th>
              {comparison.properties.map((property) => (
                <th key={property.id} scope="col" className="px-5 py-4 align-top">
                  <Link href={`/listings/${property.slug}`} className="group flex flex-col gap-2">
                    {property.imageUrls[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={property.imageUrls[0]}
                        alt=""
                        className="aspect-[4/3] w-full max-w-[16rem] rounded-xl object-cover"
                      />
                    ) : (
                      <span className="aspect-[4/3] w-full max-w-[16rem] rounded-xl bg-ink-100" />
                    )}
                    <span className="text-[14px] font-bold text-ink-900 group-hover:text-emerald-700">
                      {property.title}
                    </span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {comparison.rows.map((row) => (
              <tr key={row.field} className="border-b border-ink-100 last:border-b-0">
                <th scope="row" className="px-5 py-3.5 text-[12px] font-semibold text-ink-600">
                  {row.label}
                </th>
                {row.values.map((value, index) => (
                  <td
                    key={`${row.field}-${index}`}
                    className={
                      row.same
                        ? 'px-5 py-3.5 text-[13px] text-ink-700'
                        : 'px-5 py-3.5 text-[13px] font-semibold text-ink-900'
                    }
                  >
                    {value === null ? (
                      <span className="text-ink-400">—</span>
                    ) : typeof value === 'boolean' ? (
                      value ? (
                        'Yes'
                      ) : (
                        'No'
                      )
                    ) : (
                      String(value)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
