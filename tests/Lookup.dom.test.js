// @vitest-environment jsdom
/**
 * Lookup: không mở 2 dialog chồng nhau, và gỡ dialog khỏi DOM khi đóng.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Lookup } from '../ui/Lookup.js';

const overlays = () => document.querySelectorAll('body > .apx-popup-overlay');
const visibleOverlays = () => [...overlays()].filter(e => e.style.display !== 'none');
const tick = () => new Promise(r => setTimeout(r, 0));

let lookup;
beforeEach(async () => {
  document.body.innerHTML = '<div id="lk"></div>';
  lookup = new Lookup('#lk', {
    dataSource: [{ id: 1, name: 'X' }, { id: 2, name: 'Y' }],
    valueExpr: 'id', displayExpr: 'name', multiSelect: true, value: [],
  });
  await tick();
});

describe('Lookup popup', () => {
  it('sự kiện mở chạy 2 lần → vẫn chỉ 1 dialog', () => {
    lookup._openPicker();
    lookup._openPicker();
    document.querySelector('#lk .apx-lookup-toggle').click();
    expect(overlays().length).toBe(1);
    expect(visibleOverlays().length).toBe(1);
  });

  it('đóng bằng × → gỡ khỏi DOM; mở lại vẫn chỉ 1', () => {
    for (let i = 0; i < 3; i++) {
      lookup._openPicker();
      document.querySelector('.apx-popup-overlay .apx-popup-close').click();
    }
    expect(overlays().length).toBe(0);
    lookup._openPicker();
    expect(overlays().length).toBe(1);
  });

  it('đóng bằng Esc → gỡ khỏi DOM', () => {
    lookup._openPicker();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(overlays().length).toBe(0);
  });

  it('destroy() khi đang mở → gỡ luôn dialog', () => {
    lookup._openPicker();
    lookup.destroy();
    expect(overlays().length).toBe(0);
  });
});
