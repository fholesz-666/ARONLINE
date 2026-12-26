import { getCurrent } from "@/server/auth/session";
import { suggest } from "@/server/geo/cuzk";
import { GeoError } from "@/server/geo/cuzk";
import { badRequest, clientIp, handler, HttpError, json } from "@/server/http";
import { enforce, LIMITS } from "@/server/ratelimit";

export const GET = handler(async (req: Request) => {
  // našeptávač je i na úvodní stránce pro nepřihlášené – limit podle IP adresy
  const c = await getCurrent();
  await enforce(c ? `geo:${c.user.id}` : `geo-ip:${clientIp(req)}`, c ? LIMITS.geo : LIMITS.geoPublic);
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 3) return json({ suggestions: [] });
  if (q.length > 200) throw badRequest("Dotaz je příliš dlouhý.");
  try {
    return json({ suggestions: await suggest(q) });
  } catch (e) {
    if (e instanceof GeoError) throw new HttpError(502, "geo_unavailable", e.message);
    throw e;
  }
});
