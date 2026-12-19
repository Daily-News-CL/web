import { proxyAccountRequest } from "@/lib/api-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(
  request: Request,
  context: RouteContext<"/api/v1/[...path]">,
) {
  const { path } = await context.params;
  return proxyAccountRequest(request, path.join("/"));
}

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as DELETE,
  handle as PATCH,
};
