"use client";

// Autosave local + réessai côté serveur, adapté mobile-first.
export type SaveState = "idle" | "pending" | "saved" | "error";
export type AnswerDraft = {
  text_answer: string;
  selected_option_ids: number[];
};

type SaveOptions = {
  attemptId: number;
  questionId: number;
  payload: any;
  onState: (s: SaveState) => void;
  post: (path: string, body: any) => Promise<any>;
};

const RETRY_DELAYS = [500, 1000, 3000, 5000];

function pendingKey(attemptId: number, questionId: number) {
  return `pending_answer_${attemptId}_${questionId}`;
}

function isAnswerDraft(value: unknown): value is AnswerDraft {
  return typeof value === "object" && value !== null &&
    "text_answer" in value && typeof value.text_answer === "string" &&
    "selected_option_ids" in value && Array.isArray(value.selected_option_ids) &&
    value.selected_option_ids.every(id => typeof id === "number");
}

export function readPendingAnswer(attemptId: number, questionId: number): AnswerDraft | null {
  if (typeof window === "undefined") return null;
  const key = pendingKey(attemptId, questionId);
  const saved = localStorage.getItem(key);
  if (!saved) return null;

  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    localStorage.removeItem(key);
    console.error("Discarding invalid local answer draft", error);
    return null;
  }
  if (!isAnswerDraft(value)) {
    localStorage.removeItem(key);
    console.error("Discarding invalid local answer draft");
    return null;
  }
  return value;
}

export async function autosaveAnswer({ attemptId, questionId, payload, onState, post }: SaveOptions) {
  onState("pending");
  let lastErr: unknown = null;
  for (let i = 0; i < RETRY_DELAYS.length; i++) {
    try {
      await post(`/attempts/${attemptId}/answers/`, { question_id: questionId, ...payload });
      if (typeof window !== "undefined") {
        localStorage.removeItem(pendingKey(attemptId, questionId));
      }
      onState("saved");
      return;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, RETRY_DELAYS[i]));
    }
  }
  // Repli : stocker localement pour réessayer au retour
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(pendingKey(attemptId, questionId), JSON.stringify(payload));
    } catch (error) {
      console.error("Could not cache the unsaved answer locally", error);
    }
  }
  onState("error");
  console.error("Autosave failed", lastErr);
}
