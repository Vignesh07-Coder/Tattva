import { describe, expect, it } from 'vitest';
import { computeCoverage, type LinkedBlock } from './coverage';

const visible: LinkedBlock = { required: true, reviewStatus: 'approved', published: true };

describe('computeCoverage', () => {
  it('is no_source when nothing is linked', () => {
    expect(computeCoverage([])).toBe('no_source');
  });

  it('is no_source when linked blocks are unreviewed or unpublished', () => {
    expect(
      computeCoverage([
        { ...visible, reviewStatus: 'pending' },
        { ...visible, published: false },
      ]),
    ).toBe('no_source');
  });

  it('is ready when every required block is visible', () => {
    expect(
      computeCoverage([visible, { ...visible, required: false, reviewStatus: 'rejected' }]),
    ).toBe('ready');
  });

  it('is partial when a required block is missing', () => {
    expect(computeCoverage([visible, { ...visible, reviewStatus: 'pending' }])).toBe('partial');
  });

  it('is partial when only optional blocks exist', () => {
    expect(computeCoverage([{ ...visible, required: false }])).toBe('partial');
  });
});
