import { MapOverview } from '@/components/stratbook/MapOverview';

export default async function StratbookMapPage({
  params,
}: {
  params: Promise<{ map: string }>;
}) {
  const { map } = await params;
  return <MapOverview slug={map} />;
}
