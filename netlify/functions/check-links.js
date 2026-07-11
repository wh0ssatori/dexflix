// netlify/functions/check-links.js
// دالة مجدولة تعمل تلقائياً (Cron). تفحص كل رابط، وإذا وجدت الرابط النشط معطّل،
// تنتقل تلقائياً لأول رابط بديل شغّال من قائمة "candidates" الخاصة بنفس الزر.

import { schedule } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

const TIMEOUT_MS = 8000;

// النص اللي إذا وجد بمحتوى الصفحة يعتبر الرابط شغّال.
// يُقرأ من متغير البيئة CHECK_KEYWORD (تضيفه بإعدادات الموقع في Netlify).
const CHECK_KEYWORD = process.env.CHECK_KEYWORD || "";

async function isLinkAlive(link) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(link, { method: "GET", redirect: "follow", signal: controller.signal });

    if (res.status < 200 || res.status >= 400) return false;

    if (!CHECK_KEYWORD) return true;

    const bodyText = await res.text();
    return bodyText.includes(CHECK_KEYWORD);
  } catch (_err) {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

const runCheck = async () => {
  const store = getStore("links");
  const { blobs } = await store.list();

  const report = [];

  for (const { key: id } of blobs) {
    const record = await store.get(id, { type: "json" });
    if (!record || !record.candidates || record.candidates.length === 0) continue;

    const currentUrl = record.candidates[record.activeIndex] || record.candidates[0];
    const alive = await isLinkAlive(currentUrl);

    if (alive) {
      record.status = "ok";
      record.lastChecked = new Date().toISOString();
      report.push({ id, url: currentUrl, status: "سليم" });
    } else {
      let switched = false;
      for (let i = 0; i < record.candidates.length; i++) {
        if (i === record.activeIndex) continue;
        const candidate = record.candidates[i];
        if (await isLinkAlive(candidate)) {
          record.activeIndex = i;
          record.status = "switched";
          switched = true;
          report.push({ id, url: candidate, status: `تم التبديل من رابط معطّل إلى: ${candidate}` });
          break;
        }
      }
      if (!switched) {
        record.status = "all_broken";
        report.push({ id, url: currentUrl, status: "تحذير: كل الروابط البديلة معطّلة أيضاً" });
      }
      record.lastChecked = new Date().toISOString();
    }

    await store.setJSON(id, record);
  }

  console.log("نتيجة الفحص الدوري:", JSON.stringify(report, null, 2));

  return new Response(JSON.stringify({ checked: report.length, report }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

export const handler = schedule("0 */6 * * *", runCheck);
