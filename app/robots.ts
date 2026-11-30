import type { MetadataRoute } from "next";
import { esSitioPrueba } from "@/lib/site-mode";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (await esSitioPrueba()) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/" } };
}
