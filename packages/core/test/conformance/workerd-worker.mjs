import { runConformance } from "./fixture.mjs";

addEventListener("fetch", (event) => {
  event.respondWith(
    (async () => {
      try {
        const result = await runConformance();
        return Response.json(result);
      } catch (error) {
        return new Response(error instanceof Error ? error.message : "Conformance failed", {
          status: 500,
        });
      }
    })(),
  );
});
