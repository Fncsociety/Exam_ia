"use client";

import type { Question } from "@/types";

interface Props {
  questions: Question[];
  answers: Record<string, string>;
  onChange: (index: number, value: string) => void;
}

export default function QuestionForm({ questions, answers, onChange }: Props) {
  return (
    <div className="space-y-5">
      {questions.map((question, index) => (
        <fieldset key={index} className="rounded border bg-white p-4">
          <legend className="px-2 font-semibold">Question {index + 1}</legend>
          <p className="mb-3">{question.prompt}</p>
          {question.options?.length ? (
            <select
              className="w-full rounded border px-3 py-2"
              value={answers[index] ?? ""}
              onChange={(event) => onChange(index, event.target.value)}
            >
              <option value="">Sélectionner une réponse</option>
              {question.options.map((choice) => (
                <option key={choice.id ?? choice.text} value={choice.text}>{choice.text}</option>
              ))}
            </select>
          ) : (
            <textarea
              className="w-full rounded border px-3 py-2"
              rows={4}
              value={answers[index] ?? ""}
              onChange={(event) => onChange(index, event.target.value)}
            />
          )}
        </fieldset>
      ))}
    </div>
  );
}
