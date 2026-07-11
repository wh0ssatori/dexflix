// netlify/functions/go.js
// استخدم هذا الرابط في الزر: /go/offer1  (أو /.netlify/functions/go?id=offer1)
// الدالة تجيب الرابط النشط حالياً من التخزين وتحوّل الزائر إليه مباشرة.

import { getStore } from "@netlify/blobs";

export default async (req) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");

  if (!id) {
    return new Response("رقم/معرّف الزر (id) مفقود من الرابط.", { status: 400 });
  }

  const store = getStore("links");
  const record = await store.get(id, { type: "json" });

  if (!record || !record.candidates || record.candidates.length === 0) {
    return new Response("لا يوجد رابط مسجل لهذا المعرّف بعد.", { status: 404 });
  }

  const activeUrl = record.candidates[record.activeIndex] || record.candidates[0];

  try {
    record.clicks = (record.clicks || 0) + 1;
    await store.setJSON(id, record);
  } catch (_) {
    // نتجاهل أي خطأ في التسجيل حتى لا نؤخر تحويل المستخدم
  }

  return new Response(null, {
    status: 302,
    headers: { Location: activeUrl },
  });
};

export const config = {
  path: "/.netlify/functions/go",
};
