// netlify/functions/admin-links.js
// دالة إدارة محمية بمفتاح سري لإضافة/تعديل/عرض/حذف روابط الأزرار يدوياً.
//
// لازم تضيف متغير بيئة في Netlify باسم ADMIN_SECRET (قيمة سرية من اختيارك)
// من: Site settings → Environment variables
//
// كل طلب لازم يحمل الهيدر:  x-admin-secret: <القيمة السرية>

import { getStore } from "@netlify/blobs";

function checkAuth(req) {
  const secret = req.headers.get("x-admin-secret");
  return secret && secret === process.env.ADMIN_SECRET;
}

export default async (req) => {
  if (!checkAuth(req)) {
    return new Response(JSON.stringify({ error: "غير مصرح — تحقق من x-admin-secret" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  const store = getStore("links");
  const url = new URL(req.url);
  const id = url.searchParams.get("id");

  if (req.method === "GET" && !id) {
    const { blobs } = await store.list();
    const all = {};
    for (const { key } of blobs) {
      all[key] = await store.get(key, { type: "json" });
    }
    return json(all);
  }

  if (req.method === "GET" && id) {
    const record = await store.get(id, { type: "json" });
    if (!record) return json({ error: "غير موجود" }, 404);
    return json(record);
  }

  if (req.method === "POST") {
    const body = await req.json();
    if (!body.id || !Array.isArray(body.candidates) || body.candidates.length === 0) {
      return json({ error: "الرجاء إرسال id وقائمة candidates (روابط)" }, 400);
    }
    const record = {
      candidates: body.candidates,
      activeIndex: 0,
      status: "pending_check",
      lastChecked: null,
      clicks: 0,
    };
    await store.setJSON(body.id, record);
    return json({ message: "تم الحفظ", id: body.id, record });
  }

  if (req.method === "DELETE" && id) {
    await store.delete(id);
    return json({ message: "تم الحذف", id });
  }

  return json({ error: "طلب غير مدعوم" }, 400);
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export const config = {
  path: "/.netlify/functions/admin-links",
};
