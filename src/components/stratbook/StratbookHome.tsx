'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useStratbookContext } from './StratbookProvider';
import { AddMapForm } from './ManageMapsDialog';
import { Spinner } from './ui';

/** /stratbook: goes to the first map, or offers to create one. */
export function StratbookHome() {
  const { book } = useStratbookContext();
  const router = useRouter();
  const firstSlug = book?.maps[0]?.slug;

  useEffect(() => {
    if (firstSlug) router.replace(`/stratbook/${firstSlug}`);
  }, [firstSlug, router]);

  if (!book || firstSlug) return <Spinner label="Opening stratbook" />;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h2 className="text-2xl font-semibold">Start your stratbook</h2>
      <p className="text-foreground-secondary">
        Add the first map of your pool. You can add, rename and remove maps any
        time with the gear button next to the map list.
      </p>
      <AddMapForm onAdded={map => router.push(`/stratbook/${map.slug}`)} />
    </main>
  );
}
