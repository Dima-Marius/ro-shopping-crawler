import { notFound } from "next/navigation";
import { feed } from "@/lib/db";
import { recipes } from "@/lib/recipes";
import { Calculator } from "@/components/meals";
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const recipe = recipes.find((r) => r.slug === slug);
  if (!recipe) notFound();
  const { data, demo } = feed();
  return (
    <Calculator r={recipe} data={data.filter((o) => Object.hasOwn(recipe.needs, o.ingredient))} demo={demo} />
  );
}
