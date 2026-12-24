import { feed } from "@/lib/db";
import Radar from "@/components/radar";
export const dynamic = "force-dynamic";
export default function Page() {
  return <Radar {...feed({ includeObserved: true })} />;
}
