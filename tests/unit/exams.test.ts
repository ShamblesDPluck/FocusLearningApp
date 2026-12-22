import { describe, expect, it } from 'vitest';
import type { Exam, PlannerConfigLite } from '@/components/exams/types';
import {
  computeExamMetrics,
  DEFAULT_GRADE_SCALE,
  gradeForPercent,
  normalizeTaskMarks,
  sumTaskMarks,
} from '@/components/exams/utils';

function makeExam(overrides: Partial<Exam> = {}): Exam {
  return {
    id: 'exam-1',
    semesterId: null,
    moduleId: 'mod-1',
    name: 'Testprüfung',
    date: '2026-12-28',
    time: '09:00',
    room: '',
    difficulty: 5,
    priority: 3,
    knowledge: 0,
    estimatedHours: 22,
    goalGrade: null,
    repeatDays: [1, 3, 7],
    notes: '',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    moduleName: 'Modul',
    moduleColor: '#818CF8',
    investedMinutes: 600,
    plannedMinutes: 0,
    topics: [],
    ...overrides,
  };
}

const planner: PlannerConfigLite = {
  weekdayMinutes: { '1': 240, '2': 240, '3': 240, '4': 240, '5': 240, '6': 360, '7': 0 },
  bufferDays: 1,
  bufferRatio: 0.15,
  freeDays: [],
};

const now = new Date(2026, 11, 21, 12, 0, 0); // Montag, 21.12.2026

describe('Prüfungsmetriken', () => {
  it('zählt verbleibende Lerntage ohne Puffertage und Sonntage', () => {
    const metrics = computeExamMetrics(makeExam(), planner, now);
    expect(metrics.countdownDays).toBe(7);
    // Mo 21. bis Sa 26. = 6 Tage; So 27. ist Puffertag.
    expect(metrics.learningDaysRemaining).toBe(6);
    expect(metrics.investedHours).toBe(10);
    expect(metrics.remainingHours).toBe(12);
  });

  it('stuft den Lernplan grün, gelb und rot ein', () => {
    const green = computeExamMetrics(makeExam({ estimatedHours: 22 }), planner, now);
    expect(green.riskLevel).toBe('green');
    expect(green.riskLabel).toBe('Im Zeitplan');

    const yellow = computeExamMetrics(makeExam({ estimatedHours: 30 }), planner, now);
    expect(yellow.riskLevel).toBe('yellow');
    expect(yellow.riskLabel).toBe('Leichter Rückstand');

    const red = computeExamMetrics(makeExam({ estimatedHours: 60 }), planner, now);
    expect(red.riskLevel).toBe('red');
    expect(red.riskLabel).toBe('Erheblicher Rückstand');
  });

  it('meldet grün, wenn der geschätzte Aufwand gedeckt ist', () => {
    const metrics = computeExamMetrics(makeExam({ estimatedHours: 5, investedMinutes: 600 }), planner, now);
    expect(metrics.remainingHours).toBe(0);
    expect(metrics.riskLevel).toBe('green');
  });

  it('respektiert freie Tage', () => {
    const withFreeDays = computeExamMetrics(
      makeExam(),
      { ...planner, freeDays: ['2026-12-21', '2026-12-22'] },
      now,
    );
    expect(withFreeDays.learningDaysRemaining).toBe(4);
    expect(withFreeDays.remainingHours).toBe(12);
  });

  it('markiert vergangene Prüfungen als vergangen', () => {
    const metrics = computeExamMetrics(makeExam({ date: '2026-12-20' }), planner, now);
    expect(metrics.countdownDays).toBe(-1);
    expect(metrics.riskLevel).toBe('past');
    expect(metrics.learningDaysRemaining).toBe(0);
  });

  it('wird rot, wenn keine Lerntage mehr verfügbar sind und Aufwand offen ist', () => {
    const metrics = computeExamMetrics(
      makeExam({ date: '2026-12-22' }),
      { ...planner, bufferDays: 2 },
      now,
    );
    expect(metrics.learningDaysRemaining).toBe(0);
    expect(metrics.riskLevel).toBe('red');
  });

  it('berechnet Themenfortschritt gewichtet nach Wissensstand', () => {
    const exam = makeExam({
      estimatedHours: 22,
      topics: [
        {
          id: 't1',
          moduleId: 'mod-1',
          examId: 'exam-1',
          name: 'A',
          difficulty: 5,
          estimatedMinutes: 60,
          knowledge: 100,
          status: 'erledigt',
          lastReviewedAt: null,
          nextReviewAt: null,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 't2',
          moduleId: 'mod-1',
          examId: 'exam-1',
          name: 'B',
          difficulty: 5,
          estimatedMinutes: 60,
          knowledge: 50,
          status: 'lernen',
          lastReviewedAt: null,
          nextReviewAt: null,
          createdAt: '',
          updatedAt: '',
        },
      ],
    });
    const metrics = computeExamMetrics(exam, planner, now);
    expect(metrics.topicProgressPercent).toBeCloseTo(75, 5);
  });
});

describe('Notenschlüssel & Aufgabenpunkte', () => {
  it('berechnet Noten aus dem Standard-Notenschlüssel', () => {
    expect(gradeForPercent(92, DEFAULT_GRADE_SCALE)).toBe(1.0);
    expect(gradeForPercent(100, DEFAULT_GRADE_SCALE)).toBe(1.0);
    expect(gradeForPercent(65, DEFAULT_GRADE_SCALE)).toBe(2.7);
    expect(gradeForPercent(50, DEFAULT_GRADE_SCALE)).toBe(3.7);
    expect(gradeForPercent(44.9, DEFAULT_GRADE_SCALE)).toBe(5.0);
    expect(gradeForPercent(0, DEFAULT_GRADE_SCALE)).toBe(5.0);
    expect(gradeForPercent(null, DEFAULT_GRADE_SCALE)).toBeNull();
  });

  it('unterstützt einen individuellen Notenschlüssel', () => {
    const custom = [
      { grade: 1.0, minPercent: 80 },
      { grade: 2.0, minPercent: 60 },
      { grade: 5.0, minPercent: 0 },
    ];
    expect(gradeForPercent(79.9, custom)).toBe(2.0);
    expect(gradeForPercent(80, custom)).toBe(1.0);
  });

  it('summiert Aufgabenpunkte und begrenzt sie auf die Maximalpunkte', () => {
    const tasks = normalizeTaskMarks([
      { no: 1, maxPoints: 10, earnedPoints: 12, status: 'erledigt', note: 'AVL' },
      { no: 2, maxPoints: 10, earnedPoints: null, status: 'offen', note: '' },
      { no: 3, maxPoints: 5, earnedPoints: 2.5, status: 'schwer', note: '' },
    ]);
    expect(tasks.map((task) => task.no)).toEqual([1, 2, 3]);
    expect(tasks[0].earnedPoints).toBe(10);
    expect(sumTaskMarks(tasks)).toEqual({ points: 12.5, maxPoints: 25 });
  });
});
