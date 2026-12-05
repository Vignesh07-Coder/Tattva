import { describe, expect, it } from 'vitest';
import { arrangeOptions, scoreAnswers } from './quizScoring';

const question = (id: string) => ({
  id,
  question: id,
  options: ['a', 'b', 'c'],
  answer: 1,
  explanation: '',
  explanationOrigin: 'ai' as const,
});
const quiz = [question('q1'), question('q2')];

describe('arrangeOptions', () => {
  it('keeps the right answer when options are reordered', () => {
    expect(arrangeOptions(['a', 'b', 'c'], 1, [2, 0, 1])).toEqual({ options: ['c', 'a', 'b'], answer: 2 });
    expect(arrangeOptions(['a', 'b'], 1, null)).toEqual({ options: ['a', 'b'], answer: 1 });
  });
});

describe('scoreAnswers', () => {
  it('counts correct option text', () => {
    expect(scoreAnswers(quiz, { q1: 'b', q2: 'a' })).toEqual({ score: 1, total: 2 });
  });

  it('rejects partial, padded, invented or empty attempts', () => {
    expect(scoreAnswers(quiz, { q1: 'b' })).toBeNull();
    expect(scoreAnswers(quiz, { q1: 'b', q2: 'b', q3: 'b' })).toBeNull();
    expect(scoreAnswers(quiz, { q1: 'b', q2: 'z' })).toBeNull();
    expect(scoreAnswers([], {})).toBeNull();
  });
});
