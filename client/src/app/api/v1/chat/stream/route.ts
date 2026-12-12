export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const gateway = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:18087";
  try {
    const headers = new Headers({ "Content-Type": "application/json", Accept: "text/event-stream" });
    const authorization = request.headers.get("authorization");
    if (authorization) headers.set("Authorization", authorization);
    const upstream = await fetch(new URL("/api/v1/chat/stream", gateway), {
      method: "POST",
      headers,
      body: await request.text(),
      cache: "no-store",
      signal: request.signal,
    });
    const requestId = upstream.headers.get("X-Request-ID");
    const correlationHeaders: Record<string, string> = requestId ? { "X-Request-ID": requestId } : {};
    if (!upstream.ok || !upstream.body) {
      return new Response(upstream.body, {
        status: upstream.status,
        headers: correlationHeaders,
      });
    }

    // Flush the SSE headers while the gateway waits for the first model token.
    const stream = upstream.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(": connected\n\n"));
      },
      transform(chunk, controller) {
        controller.enqueue(chunk);
      },
    }));
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
        ...correlationHeaders,
      },
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    return Response.json({ detail: "Không kết nối được tới gateway AI." }, { status: 503 });
  }
}
