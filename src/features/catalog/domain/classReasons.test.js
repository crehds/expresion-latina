import { describe, expect, it } from 'vitest';

import { checkReason, toReasonInput } from './classReasons';

describe('checkReason', () => {
  it('requires a reason', () => {
    expect(checkReason({ reasonId: '', detail: 'x' }).errors).toEqual({ reason: 'required' });
  });

  it('requires the detail only of "other", once trimmed', () => {
    expect(checkReason({ reasonId: 'other', detail: '   ' }).errors).toEqual({ detail: 'required' });
    expect(checkReason({ reasonId: 'teacher-personal', detail: '' }).errors).toEqual({});
  });

  it('takes a detail of 500 characters and refuses 501', () => {
    expect(checkReason({ reasonId: 'other', detail: ` ${'x'.repeat(500)} ` }).errors).toEqual({});
    expect(checkReason({ reasonId: 'other', detail: 'x'.repeat(501) }).errors).toEqual({ detail: 'tooLong' });
  });

  it('says both when both are wrong', () => {
    expect(checkReason({ reasonId: '', detail: 'x'.repeat(501) }).errors)
      .toEqual({ reason: 'required', detail: 'tooLong' });
  });

  it('gives the detail trimmed, or null when empty', () => {
    expect(checkReason({ reasonId: 'other', detail: '  Ensayo ' }).value)
      .toEqual({ reasonId: 'other', detail: 'Ensayo' });
    expect(checkReason({ reasonId: 'teacher-health', detail: '  ' }).value)
      .toEqual({ reasonId: 'teacher-health', detail: null });
  });
});

describe('toReasonInput', () => {
  it('starts from a stored reason, a text without a group or nothing', () => {
    expect(toReasonInput({ id: 'teacher-health', detail: null })).toEqual({ reasonId: 'teacher-health', detail: '' });
    expect(toReasonInput({ id: null, detail: 'Congress' })).toEqual({ reasonId: '', detail: 'Congress' });
    expect(toReasonInput(null)).toEqual({ reasonId: '', detail: '' });
  });
});
