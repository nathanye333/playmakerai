import { Workspace } from "../editor/Workspace";
import { authClient } from "../auth/server";
import { SignIn, SignOut } from "../auth/SignIn";

export default async function Page({ searchParams }: { searchParams: Promise<{ auth?: string | string[] }> }) {
  const supabase = await authClient(true);
  if (!supabase) return <Workspace />;

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return <SignIn callbackFailed={(await searchParams).auth === "failed"} />;

  return <Workspace accountAction={<SignOut />} />;
}
