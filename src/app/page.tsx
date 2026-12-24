import { PlannerClient } from '@/components/PlannerClient';

// Static on purpose: opening the page costs no function run and no database
// access. PlannerClient loads everything on the client (in the viewer's
// timezone) behind a spinner; its first load also seeds an empty database.
export default function Home() {
  return <PlannerClient />;
}
