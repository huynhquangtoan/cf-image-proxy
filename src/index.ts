import { ProxyError } from "./errors";
import { handleImageRequest } from "./pipeline";
import { errorResponse } from "./responses";

export default {
  async fetch(request, env, ctx): Promise<Response> {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") {
        throw new ProxyError(
          405,
          "method_not_allowed",
          "Only GET and HEAD requests are supported.",
        );
      }

      const url = new URL(request.url);
      if (url.pathname === "/healthz") {
        return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
      }

      return await handleImageRequest(request, env, ctx);
    } catch (error) {
      return errorResponse(error);
    }
  },
} satisfies ExportedHandler<Env>;
