import { feed } from "@/lib/db";
import { recipes, scaled } from "@/lib/recipes";
import { optimize } from "@/lib/pricing";
import { Meals } from "@/components/meals";
export const dynamic = "force-dynamic";
export default function Page() {
  const { data, demo } = feed({ includeObserved: true });
  const pricesFor = (discountsOnly: boolean) =>
    recipes.map((r) => {
      const b = optimize(scaled(r, 2), discountsOnly ? data.filter((o) => !o.observed) : data).split;
      return b ? b.total / 2 : null;
    });
  return (
    <Meals
      demo={demo}
      prices={pricesFor(false)}
      discounts={data.some((o) => o.observed) ? pricesFor(true) : undefined}
    />
  );
}
