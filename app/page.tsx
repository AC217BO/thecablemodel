import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();

  const { data } = await supabase
    .from("relationships")
    .select("id")
    .eq("id", "universe")
    .single();

  return (
    <main className="flex h-screen w-screen items-center justify-center bg-[#f7f7f5]">
      {data && (
        <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full border border-[#1a1a1a] text-[14px] text-[#1a1a1a]">
          {data.id}
        </div>
      )}
    </main>
  );
}
