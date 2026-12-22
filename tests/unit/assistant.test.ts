import { describe, expect, it } from 'vitest';
import { scoreTaskCandidate, scoreTopicCandidate } from '../../server/services/assistant';

const now = new Date(2026, 11, 21, 10, 0, 0);

function task(overrides: Partial<Parameters<typeof scoreTaskCandidate>[0]> = {}) {
  return {
    id: 'task-1',
    title: 'Aufgabe',
    priority: 'medium',
    dueDate: null,
    estimatedMinutes: 25,
    status: 'open',
    important: false,
    urgent: false,
    moduleId: null,
    moduleName: null,
    moduleColor: null,
    ...overrides,
  };
}

function topic(overrides: Partial<Parameters<typeof scoreTopicCandidate>[0]> = {}) {
  return {
    id: 'topic-1',
    name: 'Thema',
    difficulty: 5,
    knowledge: 50,
    estimatedMinutes: 50,
    status: 'lernen',
    nextReviewAt: null,
    moduleId: 'module-1',
    moduleName: 'Mathematik',
    moduleColor: '#818CF8',
    examId: null,
    examName: null,
    examDate: null,
    examPriority: 3,
    ...overrides,
  };
}

describe('Lernassistent – Scoring', () => {
  it('bevorzugt überfällige, wichtige und dringende Aufgaben', () => {
    const overdue = scoreTaskCandidate(
      task({
        priority: 'urgent',
        important: true,
        urgent: true,
        dueDate: new Date(now.getTime() - 3 * 86400000).toISOString(),
        estimatedMinutes: 20,
      }),
      25,
      now,
    );
    const later = scoreTaskCandidate(
      task({
        priority: 'low',
        dueDate: new Date(now.getTime() + 10 * 86400000).toISOString(),
        estimatedMinutes: 90,
      }),
      25,
      now,
    );
    expect(overdue.score).toBeGreaterThan(later.score);
    expect(overdue.reasons.join(' ')).toContain('überfällig');
  });

  it('belohnt eine Aufgabe, die in die verfügbare Zeit passt', () => {
    const fitting = scoreTaskCandidate(task({ estimatedMinutes: 20 }), 25, now);
    const tooLong = scoreTaskCandidate(task({ estimatedMinutes: 180 }), 25, now);
    expect(fitting.score).toBeGreaterThan(tooLong.score);
    expect(fitting.reasons.join(' ')).toContain('25 Minuten');
  });

  it('bevorzugt dringende Prüfungsthemen mit geringem Wissensstand', () => {
    const nearExam = scoreTopicCandidate(
      topic({
        examId: 'exam-1',
        examName: 'Klausur',
        examDate: '2026-12-29',
        examPriority: 5,
        knowledge: 20,
        difficulty: 9,
      }),
      50,
      now,
    );
    const noExam = scoreTopicCandidate(topic({ knowledge: 90, difficulty: 2 }), 50, now);
    expect(nearExam.score).toBeGreaterThan(noExam.score);
    expect(nearExam.reasons.join(' ')).toContain('Prüfung');
    expect(nearExam.reasons.join(' ')).toContain('Wissensstand');
  });

  it('kennzeichnet fällige Wiederholungen', () => {
    const due = scoreTopicCandidate(
      topic({ nextReviewAt: new Date(now.getTime() - 4 * 86400000).toISOString() }),
      50,
      now,
    );
    expect(due.reasons.join(' ')).toContain('nicht wiederholt');
    expect(due.score).toBeGreaterThan(scoreTopicCandidate(topic(), 50, now).score);
  });
});
