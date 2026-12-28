import { afterAll, expect, it } from "vitest";
import { cleanUp, Client, createUser } from "../support/app";

afterAll(cleanUp);

it("gives a visitor and a signed-in student their own CSRF token", async () => {
  const visitor = await new Client().get<{ token: string }>("/api/auth/csrf");
  const student = await createUser();
  const signedIn = await student.client.get<{ token: string }>("/api/auth/csrf");
  expect([visitor.status, signedIn.status]).toEqual([200, 200]);
  expect(signedIn.data.token).not.toBe(visitor.data.token);
  expect(signedIn.headers.get("cache-control")).toBe("no-store");
});
