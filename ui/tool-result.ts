import { z } from "zod";

export type CallTool = (
  name: string,
  args: Record<string, unknown>,
) => Promise<unknown>;
const resultSchema = z.object({
  _meta: z.object({ "sidequest/sign-in": z.string().optional() }).optional(),
  isError: z.boolean().optional(),
  structuredContent: z.object({ data: z.unknown() }).optional(),
});
export class SignInRequired extends Error {
  constructor(readonly url: string) { super("Sign in to see your games."); }
}
export function readToolData(result: unknown): unknown {
  const parsed = resultSchema.parse(result);
  const signIn = parsed._meta?.["sidequest/sign-in"];
  if (parsed.isError && signIn) {
    const url = new URL(signIn);
    if ((url.protocol === "https:" || (url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname))) && url.pathname === "/creator/sign-in")
      throw new SignInRequired(url.href);
  }
  if (parsed.isError)
    throw new Error(
      "The catalog could not complete this request.",
    );
  return parsed.structuredContent?.data;
}
