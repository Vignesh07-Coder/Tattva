import { afterEach, describe, expect, it, vi } from 'vitest';
import bank from '../data/icclQuiz.json';
import { ICCL_MOCKS, JAVA_QUIZZES, JAVA_REVISION, loadProgress, mockQuestions, saveProgress, score } from './quiz';

const all = ICCL_MOCKS.flatMap((m) => mockQuestions(m.id));

describe('ICCL mock quizzes', () => {
  it('has four mocks of 100 different questions, 80 from the practice document', () => {
    expect(ICCL_MOCKS).toHaveLength(4);
    const documentIds = new Set(bank.questions.filter((q) => q.source === 'practice-document').map((q) => q.id));
    for (const mock of ICCL_MOCKS) {
      const ids = mockQuestions(mock.id).map((q) => q.id);
      expect(new Set(ids).size).toBe(100);
      expect(ids.filter((id) => documentIds.has(id))).toHaveLength(80);
    }
  });

  it('uses every question, and every document question at least twice', () => {
    const uses = new Map<string, number>();
    all.forEach((q) => uses.set(q.id, (uses.get(q.id) ?? 0) + 1));
    for (const q of bank.questions) {
      expect(uses.get(q.id) ?? 0, q.question).toBeGreaterThanOrEqual(q.source === 'slides' ? 1 : 2);
    }
  });

  it('keeps the right answer when options are reordered', () => {
    const byId = new Map(bank.questions.map((q) => [q.id, q]));
    for (const q of all) {
      const original = byId.get(q.id)!;
      expect(q.options[q.answer]).toBe(original.options[original.answer]);
    }
  });

  it('has no repeated question text or repeated option', () => {
    const texts = bank.questions.map((q) => q.question.toLowerCase());
    expect(new Set(texts).size).toBe(texts.length);
    for (const q of bank.questions) expect(new Set(q.options).size, q.question).toBe(q.options.length);
  });

  it('explains every question', () => {
    for (const q of all) expect(q.explanation, q.question).not.toBe('');
  });

  it('scores only correct choices', () => {
    const questions = mockQuestions('mock-1');
    const [first, second] = questions;
    expect(score(questions, { [first!.id]: first!.answer, [second!.id]: (second!.answer + 1) % 4 })).toBe(1);
  });
});

describe('Java quizzes and revision sheet', () => {
  it('has four quizzes of 20 different, explained questions', () => {
    expect(JAVA_QUIZZES).toHaveLength(4);
    for (const quiz of JAVA_QUIZZES) {
      const questions = mockQuestions(quiz.id);
      expect(new Set(questions.map((q) => q.question)).size).toBe(20);
      for (const q of questions) {
        expect(new Set(q.options).size, q.question).toBe(4);
        expect(q.options[q.answer], q.question).toBeDefined();
        expect(q.explanation, q.question).not.toBe('');
      }
    }
  });

  it('has 30 revision questions, each ending with a question mark', () => {
    expect(JAVA_REVISION).toHaveLength(30);
    for (const item of JAVA_REVISION) expect(item.question.endsWith('?'), item.question).toBe(true);
  });
});

describe('saved progress', () => {
  const useStorage = () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    return store;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('restores answers for the same mock only', () => {
    useStorage();
    const [first] = mockQuestions('mock-1');
    saveProgress('mock-1', { [first!.id]: 2 });
    expect(loadProgress('mock-1')).toEqual({ [first!.id]: 2 });
    expect(loadProgress('mock-2')).toEqual({});
  });

  it('clears when saved empty', () => {
    useStorage();
    const [first] = mockQuestions('mock-1');
    saveProgress('mock-1', { [first!.id]: 1 });
    saveProgress('mock-1', {});
    expect(loadProgress('mock-1')).toEqual({});
  });

  it('ignores damaged or blocked storage', () => {
    useStorage().set('tattva_quiz_mock-1', 'not json');
    expect(loadProgress('mock-1')).toEqual({});
    vi.unstubAllGlobals();
    expect(loadProgress('mock-1')).toEqual({});
    expect(() => saveProgress('mock-1', {})).not.toThrow();
  });
});
