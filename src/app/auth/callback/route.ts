import { NextResponse, type NextRequest } from "next/server";
import { authClient } from "../../../auth/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const supabase = await authClient();
  let signedIn = false;

  if (supabase && !params.has("error")) {
    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      signedIn = !error && Boolean(data.session);
    } else if (tokenHash && params.get("type") === "email") {
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
      signedIn = !error && Boolean(data.session);
    }
  }

  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: signedIn ? "/" : "/?auth=failed",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
