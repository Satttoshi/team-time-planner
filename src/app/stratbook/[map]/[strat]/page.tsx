import { StratDetail } from '@/components/stratbook/StratDetail';

export default async function StratbookStratPage({
  params,
}: {
  params: Promise<{ map: string; strat: string }>;
}) {
  const { map, strat } = await params;
  return <StratDetail slug={map} stratId={Number(strat)} />;
}
