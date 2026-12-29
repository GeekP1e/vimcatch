import { beforeEach, describe, expect, it } from 'vitest';
import * as state from '../../js/core/game-state.js';
import { handleNormalMode } from '../../js/core/vim-commands.js';
import { replay } from '../golden/replay.js';

const press = key => handleNormalMode({
    key,
    preventDefault() {},
    ctrlKey: key === 'Control',
    altKey: key === 'Alt',
    metaKey: key === 'Meta',
    shiftKey: key === 'Shift' || key === '@' || /^[A-Z]$/.test(key)
});

describe('macro register modifier keys', () => {
    beforeEach(() => {
        state.resetGameState();
        state.setContent(['abcdef']);
        state.setCursor({ row: 0, col: 0 });
    });

    it.each(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'])(
        'keeps a pending replay register after %s', modifier => {
            ['q', 'a', 'x', 'q', '@', modifier, 'a'].forEach(press);
            expect(state.getContent()).toEqual(['cdef']);
            expect(state.getMode()).toBe('NORMAL');
        }
    );

    it('replays @@ when Shift is pressed again before the second @', () => {
        ['q', 'a', 'x', 'q', 'Shift', '@', 'a', 'Shift', '@', 'Shift', '@'].forEach(press);
        expect(state.getContent()).toEqual(['def']);
    });

    it('records a register selected with Shift and an uppercase letter', () => {
        ['q', 'Shift', 'A', 'x', 'q', 'Shift', '@', 'a'].forEach(press);
        expect(state.getContent()).toEqual(['cdef']);
        expect(state.getMode()).toBe('NORMAL');
    });

    it('records and replays a shifted Normal-mode command', () => {
        ['q', 'a', 'Shift', 'D', 'q'].forEach(press);
        state.setContent(['abcdef']);
        state.setCursor({ row: 0, col: 0 });
        ['Shift', '@', 'a'].forEach(press);
        expect(state.getContent()).toEqual(['']);
    });
});

describe.each(['NORMAL', 'v', 'V'])('counted arrow movement in %s', mode => {
    beforeEach(() => {
        state.resetGameState();
        state.setContent(['abcdef', 'ghijkl', 'mnopqr']);
        state.setCursor({ row: 1, col: 2 });
        if (mode !== 'NORMAL') replay([mode]);
    });

    it.each([
        ['ArrowLeft', { row: 1, col: 0 }],
        ['ArrowRight', { row: 1, col: 4 }],
        ['ArrowUp', { row: 0, col: 2 }],
        ['ArrowDown', { row: 2, col: 2 }]
    ])('moves with 2 %s and retains the selection mode', (key, cursor) => {
        replay(['2', key]);
        expect(state.getCursor()).toEqual(cursor);
        expect(state.getMode()).toBe(mode === 'NORMAL' ? 'NORMAL' : 'VISUAL');
        expect(state.getCountBuffer()).toBe('');
        if (mode !== 'NORMAL') {
            const anchor = { row: 1, col: 2 };
            const reversed = cursor.row < anchor.row || (cursor.row === anchor.row && cursor.col < anchor.col);
            const start = reversed ? cursor : anchor;
            const end = reversed ? anchor : cursor;
            expect(state.getVisualSelection()).toEqual(mode === 'V'
                ? { start: { row: start.row, col: 0 }, end: { row: end.row, col: 5 }, linewise: true }
                : { start, end });
            expect(state.getVisualLinewise()).toBe(mode === 'V');
        }
    });
});

describe.each(['d', 'g'])('arrow movement interrupts a pending %s command', prefix => {
    beforeEach(() => {
        state.resetGameState();
        state.setContent(['abcdef', 'ghijkl', 'mnopqr']);
        state.setCursor({ row: 1, col: 2 });
    });

    it.each([
        ['ArrowLeft', 'h', { row: 1, col: 1 }],
        ['ArrowRight', 'l', { row: 1, col: 3 }],
        ['ArrowUp', 'k', { row: 0, col: 2 }],
        ['ArrowDown', 'j', { row: 2, col: 2 }]
    ])('does not join commands across %s', (key, motion, cursor) => {
        replay([prefix, key, prefix]);
        expect(state.getContent()).toEqual(['abcdef', 'ghijkl', 'mnopqr']);
        expect(state.getCursor()).toEqual(cursor);
        expect(state.getCommandHistory()).toBe(prefix + motion + prefix);
    });
});
