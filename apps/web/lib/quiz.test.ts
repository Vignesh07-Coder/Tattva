import { afterEach, describe, expect, it, vi } from 'vitest';
import { groupBySubject, loadAttempt, loadProgress, saveAttempt, saveProgress, score } from './quiz';

const question = (id: string) => ({
  id,
  question: id,
  options: ['a', 'b', 'c'],
  answer: 1,
  explanation: '',
  explanationOrigin: 'ai' as const,
});
const questions = [question('q1'), question('q2')];

function useStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  return store;
}
afterEach(() => vi.unstubAllGlobals());

describe('quiz helpers', () => {
  it('scores only correct choices', () => {
    expect(score(questions, { q1: 1, q2: 0 })).toBe(1);
  });

  it('groups quizzes by subject in order', () => {
    const quiz = (id: string, slug: string) => ({
      id,
      title: id,
      unit: null,
      questionCount: 1,
      subject: { slug, title: slug, institution: 'I', semester: 3 },
    });
    const groups = groupBySubject([quiz('a', 'x'), quiz('b', 'y'), quiz('c', 'x')]);
    expect(groups.map((g) => [g.subject.slug, g.quizzes.map((q) => q.id)])).toEqual([
      ['x', ['a', 'c']],
      ['y', ['b']],
    ]);
  });
});

describe('saved progress', () => {
  it('restores answers by option text, for the same quiz only', () => {
    const store = useStorage();
    store.set('tattva_quiz_one', JSON.stringify({ q1: 'c', q2: 'gone' }));
    expect(loadProgress('one', questions)).toEqual({ q1: 2 });
    expect(loadProgress('two', questions)).toEqual({});
    saveProgress('one', questions, { q2: 0 });
    expect(loadProgress('one', questions)).toEqual({ q2: 0 });
  });

  it('ignores damaged or blocked storage', () => {
    useStorage().set('tattva_quiz_one', 'not json');
    expect(loadProgress('one', questions)).toEqual({});
    vi.unstubAllGlobals();
    expect(loadProgress('one', questions)).toEqual({});
    expect(() => saveProgress('one', questions, {})).not.toThrow();
  });
});

describe('attempt marker', () => {
  it('is kept per quiz and can be cleared', () => {
    useStorage();
    saveAttempt('one', { id: 'a', saved: false });
    expect(loadAttempt('one')).toEqual({ id: 'a', saved: false });
    expect(loadAttempt('two')).toBeNull();
    saveAttempt('one', null);
    expect(loadAttempt('one')).toBeNull();
  });
});
