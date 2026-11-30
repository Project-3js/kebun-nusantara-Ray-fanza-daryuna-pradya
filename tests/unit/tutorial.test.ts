import { describe, expect, it } from 'vitest';
import { TUTORIAL_STEPS, createTutorialState, currentTutorialStep, recordTutorialEvent, restartTutorial, skipTutorial } from '../../src/tutorial/tutorial';

describe('tutorial', () => {
  it('advances one step per completed activity in order', () => {
    let s = createTutorialState();
    expect(currentTutorialStep(s)?.id).toBe('move');
    s = recordTutorialEvent(s, 'moved');
    expect(currentTutorialStep(s)?.id).toBe('camera');
  });

  it('remembers activities done early so the player never gets stuck', () => {
    let s = createTutorialState();
    s = recordTutorialEvent(s, 'tilled');
    s = recordTutorialEvent(s, 'planted');
    expect(currentTutorialStep(s)?.id).toBe('move');
    s = recordTutorialEvent(s, 'moved');
    s = recordTutorialEvent(s, 'camera');
    expect(currentTutorialStep(s)?.id).toBe('water');
  });

  it('completes after every step and then ignores further events', () => {
    let s = createTutorialState();
    for (const step of TUTORIAL_STEPS) s = recordTutorialEvent(s, step.event);
    expect(s.status).toBe('completed');
    expect(currentTutorialStep(s)).toBeNull();
    expect(recordTutorialEvent(s, 'moved')).toBe(s);
  });

  it('can be skipped and replayed from the start', () => {
    const skipped = skipTutorial(recordTutorialEvent(createTutorialState(), 'moved'));
    expect(skipped.status).toBe('skipped');
    expect(currentTutorialStep(skipped)).toBeNull();
    const again = restartTutorial();
    expect(again).toEqual({ status: 'active', stepIndex: 0, seen: [] });
  });

  it('has device-specific instructions for every step', () => {
    for (const step of TUTORIAL_STEPS) {
      expect(step.desktop.length).toBeGreaterThan(10);
      expect(step.touch.length).toBeGreaterThan(10);
    }
  });
});
