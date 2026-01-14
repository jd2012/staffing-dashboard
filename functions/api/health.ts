import { json } from "./_utils";

export const onRequestGet: PagesFunction<{ DB: D1Database }> = async () => {
  return json({ ok: true });
};
