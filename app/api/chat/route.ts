import { parseRepo } from "@/lib/services/github";
import { streamQuestion } from "@/lib/services/rag";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const { allowed, retryAfterSec } = checkRateLimit(
      `chat:${ip}`,
      20,
      5 * 60 * 1000
    );

    if (!allowed) {
      return new Response(
        JSON.stringify({ error: `Too many questions. Try again in ${retryAfterSec}s.` }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(retryAfterSec),
          },
        }
      );
    }

    const body = await req.json();
    const { repo, question } = body ?? {};

    if (
      !repo ||
      typeof repo !== "string" ||
      !question ||
      typeof question !== "string"
    ) {
      return new Response(
        JSON.stringify({ error: "repo and question are required" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    if (question.trim().length > 1000) {
      return new Response(
        JSON.stringify({ error: "Question must be 1000 characters or fewer" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const { repoKey } = parseRepo(repo);
    const result = await streamQuestion(repoKey, question.trim());

    if (result.empty) {
      return new Response(
        JSON.stringify({
          repo: repoKey,
          question: question.trim(),
          status: "completed",
          answer:
            "No indexed content was found for this repo. Index it first, then try again.",
          sources: [],
          commitSha: null,
          ref: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // Stream SSE-style newline-delimited JSON to the client
    const { stream, sources, commitSha, ref } = result;

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        // Send metadata first so the client can render sources immediately
        const meta = JSON.stringify({
          type: "meta",
          repo: repoKey,
          sources,
          commitSha: commitSha ?? null,
          ref: ref ?? null,
        });
        controller.enqueue(encoder.encode(meta + "\n"));

        try {
          for await (const event of stream) {
            if (event.type === "response.output_text.delta") {
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({ type: "delta", text: event.delta }) + "\n"
                )
              );
            } else if (event.type === "response.refusal.delta") {
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({ type: "delta", text: event.delta }) + "\n"
                )
              );
            } else if (
              event.type === "response.failed" ||
              event.type === "response.incomplete"
            ) {
              const reason =
                (event.response as any).error?.message ||
                (event.response as any).incomplete_details?.reason ||
                event.response.status;
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    type: "error",
                    error: `Response ${event.response.status}: ${reason}`,
                  }) + "\n"
                )
              );
            } else if (event.type === "error") {
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({ type: "error", error: (event as any).message ?? "Stream error" }) + "\n"
                )
              );
            } else if (event.type === "response.completed") {
              controller.enqueue(
                encoder.encode(JSON.stringify({ type: "done" }) + "\n")
              );
            }
          }
        } catch (err: any) {
          controller.enqueue(
            encoder.encode(
              JSON.stringify({ type: "error", error: err.message ?? "Stream error" }) + "\n"
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-cache",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err: any) {
    console.error("[API] Chat route error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Failed to process chat question" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
