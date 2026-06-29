import { describe, expect, it } from "vitest";

import worker from "../src/index";
import { executionContext } from "./helpers";

describe("worker", () => {
  it("responds with 404 for unknown routes", async () => {
    const response = await worker.fetch(
      new Request("https://example.com/"),
      {},
      executionContext(),
    );

    expect(response.status).toBe(404);
  });
});
