import { NextResponse } from "next/server";
import type { ZodType } from "zod";

export const json = (data: unknown, status = 200, headers?: HeadersInit) =>
  NextResponse.json(data, { status, headers });

export const error = (status: number, message: string, details?: unknown) =>
  json({ error: message, ...(details ? { details } : {}) }, status);

// Parses the JSON body with a zod schema. Returns either the data or a ready 400 response.
export async function parseBody<T>(req: Request, schema: ZodType<T>) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { response: error(400, "Body must be JSON") } as const;
  }
  const result = schema.safeParse(raw);
  if (!result.success) return { response: error(400, "Invalid input", result.error.issues) } as const;
  return { data: result.data } as const;
}
