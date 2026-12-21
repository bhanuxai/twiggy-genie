import { z } from "zod";

export const dietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
const allergens = z.array(z.string().trim().toLowerCase().min(1)).max(20);

export const signupSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(8).max(100),
  name: z.string().trim().max(80).default(""),
});

export const loginSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  password: z.string().min(1),
});

export const profileSchema = z.object({
  name: z.string().trim().max(80),
  address: z.string().trim().max(300),
  city: z.string().trim().max(60),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  diet: dietSchema,
  allergens,
  defaultBudget: z.number().int().min(50).max(100000),
}).partial();

// Required contract: POST /api/eval/token
export const evalProfileSchema = z.object({
  diet: dietSchema,
  allergens: allergens.default([]),
  city: z.string().trim().min(1).max(60),
  budget: z.number().int().min(1).max(100000).default(500),
});
