import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

async function UniverseEntities() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("relationships")
    .select("a_id, b_id")
    .or("a_id.eq.universe,b_id.eq.universe");

  if (error) {
    return <pre className="text-red-600 text-xs">{error.message}</pre>;
  }

  if (!data || data.length === 0) {
    return <pre className="text-xs text-[#1a1a1a]">0 rows returned</pre>;
  }

  const entityIds = Array.from(
    new Set(data.flatMap((row) => [row.a_id, row.b_id]))
  );

  return (
    <>
      {entityIds.map((id) => (
        <div
          key={id}
          className="flex h-[120px] w-[120px] items-center justify-center rounded-full border border-[#1a1a1a] text-[14px] text-[#1a1a1a]"
        >
          {id}
        </div>
      ))}
    </>
  );
}

export default function Home() {
  return (
    <main className="flex h-screen w-screen flex-wrap items-center justify-center gap-6 bg-[#f7f7f5]">
      <Suspense fallback={null}>
        <UniverseEntities />
      </Suspense>
    </main>
  );
}
