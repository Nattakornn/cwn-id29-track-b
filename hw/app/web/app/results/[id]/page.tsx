import { notFound } from "next/navigation";
import { ItemDetail } from "./ItemDetail";

export const dynamic = "force-dynamic";

// Access (G12) is checked by middleware.ts before this page renders.
export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id)) notFound();
  return <ItemDetail id={id} />;
}
