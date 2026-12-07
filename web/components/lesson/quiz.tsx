"use client";

import { useRef, useState } from "react";
import type { Attempt, LessonView } from "@/lib/api";
import { QuestionCard } from "./question-card";
import { QuizResult } from "./quiz-result";

type Props = { view: LessonView; title?: string; onAttempt: (attempt: Attempt) => void; onOpenNewSource: () => void };

/** Đặt key={lesson.id} ở nơi dùng: đổi nguồn là đổi sang bài khác. */
export function Quiz({ view, title = "Kiểm tra", onAttempt, onOpenNewSource }: Props) {
  const [run, setRun] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const { questions } = view.quiz;

  return (
    <div className="space-y-6">
      <section aria-labelledby="quiz" className="space-y-4">
        <h2 id="quiz" ref={heading} tabIndex={-1} className="text-xl font-semibold">
          {title}: {questions.length} câu
        </h2>
        <p className="text-muted-foreground">Câu trích làm căn cứ hiện sau khi bạn trả lời, để không lộ đáp án.</p>
        <ol className="space-y-5">
          {questions.map((question, i) => (
            <li key={`${run} ${question.id}`}>
              <QuestionCard
                goalId={view.goal_id}
                position={view.position}
                number={i + 1}
                question={question}
                onAnswered={(attempt) => {
                  setAttempts((all) => [...all, attempt]);
                  onAttempt(attempt);
                }}
              />
            </li>
          ))}
        </ol>
      </section>
      {attempts.length > 0 && (
        <QuizResult
          attempts={attempts}
          total={questions.length}
          onOpenNewSource={onOpenNewSource}
          onRestart={() => {
            setRun(run + 1);
            setAttempts([]);
            heading.current?.focus();
          }}
        />
      )}
    </div>
  );
}
