import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import CableCanvas from "@/components/CableCanvas";

async function InitialCanvas() {
  const supabase = await createClient();
  const { data } = await supabase.from("relationships").select("a_id, b_id");
  return <CableCanvas initialRows={data ?? []} />;
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <InitialCanvas />
    </Suspense>
  );
}
