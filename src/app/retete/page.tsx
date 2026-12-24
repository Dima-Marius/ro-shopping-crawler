import { feed } from "@/lib/db";
import { recipes, scaled } from "@/lib/recipes";
import { optimize } from "@/lib/pricing";
import { Meals } from "@/components/meals";
export const dynamic = "force-dynamic";
export default function Page() {
  const { data, demo } = feed();
  return (
    <Meals
      demo={demo}
      prices={recipes.map((r) => {
        const b = optimize(scaled(r, 2), data).split;
        return b ? b.total / 2 : null;
      })}
    />
  );
}
