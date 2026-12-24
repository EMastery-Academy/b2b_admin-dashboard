import type { BadgeDef } from "@/components/ui/kit";
import type { AssessmentStatus } from "@/lib/api/assessments";

export const STATUS: Record<AssessmentStatus, BadgeDef> = {
  published: { label: { ar: "منشور", en: "Published" }, tone: "success" },
  draft: { label: { ar: "غير منشور", en: "Not published" }, tone: "info" },
  archived: { label: { ar: "مؤرشف", en: "Archived" }, tone: "neutral" },
};
