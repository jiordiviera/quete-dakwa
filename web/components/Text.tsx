"use client";

import { useLang } from "./useLang";

export default function Text({ fr, en }: { fr: string; en: string }) {
  return useLang().tr(fr, en);
}
