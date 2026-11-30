// @ts-check
/**
 * Editors: TextBox, NumberBox, ComboBox (đơn / nhiều), AutoComplete, TagBox,
 * DateBox, CheckBox, Switch, MultiSwitch, TextArea, RadioGroup, RangeSlider,
 * DropDownBox, Lookup — render, thao tác thật, getValue/setValue,
 * onValueChanged, validate, disabled.
 */
const { test, expect } = require('./_helpers');

const ITEMS = [{ id: 1, name: 'Hà Nội' }, { id: 2, name: 'Hải Phòng' }, { id: 3, name: 'Đà Nẵng' }, { id: 4, name: 'Cần Thơ' }];

test.describe('TextBox', () => {
  test('gõ → getValue + onValueChanged; validate required', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.ed = new ApexGridV2.TextBox(s, {
        placeholder: 'Tên', validationRules: [{ type: 'required', message: 'Bắt buộc' }],
        onValueChanged: e => log.push(e.value),
      });
      return s;
    });
    const input = page.locator(`${sel} input.apx-input`);
    await expect(input).toHaveAttribute('placeholder', 'Tên');
    await input.fill('Nguyễn Văn A');
    await input.blur();
    expect(await page.evaluate(() => ed.getValue())).toBe('Nguyễn Văn A');
    expect(await page.evaluate(() => log.at(-1))).toBe('Nguyễn Văn A');
    await page.evaluate(() => ed.setValue(''));
    const errors = await page.evaluate(() => ed.validate());
    expect(JSON.stringify(errors)).toContain('Bắt buộc');
    await page.evaluate(() => ed.setDisabled(true));
    await expect(input).toBeDisabled();
  });
});

test.describe('NumberBox', () => {
  test('nút +/− theo step, chặn trong min/max', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.ed = new ApexGridV2.NumberBox(s, { value: 9, min: 0, max: 10, step: 1, showSpinButtons: true });
      return s;
    });
    await page.click(`${sel} .apx-spin-up`);
    expect(await page.evaluate(() => ed.getValue())).toBe(10);
    await page.click(`${sel} .apx-spin-up`);
    expect(await page.evaluate(() => ed.getValue()), 'không vượt max').toBe(10);
    await page.click(`${sel} .apx-spin-dn`);
    expect(await page.evaluate(() => ed.getValue())).toBe(9);
    const input = page.locator(`${sel} input`);
    await input.fill('5');
    await input.blur();
    expect(await page.evaluate(() => ed.getValue())).toBe(5);
  });
});

test.describe('ComboBox', () => {
  test('chọn đơn: mở, tìm, chọn mục', async ({ page }) => {
    const sel = await page.evaluate(items => {
      const s = mount();
      window.ed = new ApexGridV2.ComboBox(s, {
        dataSource: items, valueExpr: 'id', displayExpr: 'name', searchEnabled: true,
        onValueChanged: e => log.push(e.value),
      });
      return s;
    }, ITEMS);
    await page.click(`${sel} .apx-cb-trigger`);
    const dd = page.locator(`${sel} .apx-dropdown`);
    await expect(dd).toBeVisible();
    await expect(dd.locator('.apx-dd-item')).toHaveCount(4);
    await dd.locator('.apx-dd-search-input').fill('đà');
    await expect(dd.locator('.apx-dd-item')).toHaveCount(1);
    await dd.locator('.apx-dd-item').first().click();
    expect(await page.evaluate(() => ed.getValue())).toBe(3);
    await expect(page.locator(`${sel} .apx-cb-display`)).toHaveText('Đà Nẵng');
    await expect(dd).toBeHidden();
    expect(await page.evaluate(() => log)).toEqual([3]);
  });

  test('chọn nhiều (multiSelect)', async ({ page }) => {
    const sel = await page.evaluate(items => {
      const s = mount();
      window.ed = new ApexGridV2.ComboBox(s, { dataSource: items, valueExpr: 'id', displayExpr: 'name', multiSelect: true });
      return s;
    }, ITEMS);
    await page.click(`${sel} .apx-cb-trigger`);
    const items = page.locator(`${sel} .apx-dd-item:not(.apx-dd-select-all)`);
    await items.nth(0).click();
    await items.nth(2).click();
    const confirm = page.locator(`${sel} .apx-dd-confirm`);
    if (await confirm.count()) await confirm.click();
    expect((await page.evaluate(() => ed.getValue())).map(Number).sort()).toEqual([1, 3]);
  });

  test('setValue hiển thị text; reset', async ({ page }) => {
    const sel = await page.evaluate(items => {
      const s = mount();
      window.ed = new ApexGridV2.ComboBox(s, { dataSource: items, valueExpr: 'id', displayExpr: 'name' });
      return s;
    }, ITEMS);
    await page.evaluate(() => ed.setValue(2));
    await expect(page.locator(`${sel} .apx-cb-display`)).toHaveText('Hải Phòng');
    await page.evaluate(() => ed.reset());
    expect(await page.evaluate(() => ed.getValue())).toBeFalsy();
  });
});

test.describe('AutoComplete & TagBox', () => {
  test('AutoComplete gợi ý theo chữ gõ, chọn gợi ý', async ({ page }) => {
    const sel = await page.evaluate(items => {
      const s = mount();
      window.ed = new ApexGridV2.AutoComplete(s, { dataSource: items, valueExpr: 'name', displayExpr: 'name' });
      return s;
    }, ITEMS);
    const input = page.locator(`${sel} input`).first();
    await input.click();
    await input.fill('Hả');
    const dd = page.locator(`${sel} .apx-ac-dropdown`);
    await expect(dd).toBeVisible();
    const items = dd.locator('.apx-dd-item, li, [role="option"]');
    await expect(items.first()).toContainText('Hải Phòng');
    await items.first().click();
    expect(await page.evaluate(() => ed.getValue())).toBe('Hải Phòng');
  });

  test('TagBox giữ nhiều giá trị', async ({ page }) => {
    await page.evaluate(items => {
      const s = mount();
      window.ed = new ApexGridV2.TagBox(s, { dataSource: items, valueExpr: 'id', displayExpr: 'name' });
    }, ITEMS);
    await page.evaluate(() => ed.setValue([1, 4]));
    expect(await page.evaluate(() => ed.getValue())).toEqual([1, 4]);
  });
});

test.describe('DateBox', () => {
  test('mở lịch, chọn ngày, định dạng hiển thị', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.ed = new ApexGridV2.DateBox(s, { value: '2026-03-10', displayFormat: 'dd/MM/yyyy', onValueChanged: e => log.push(e.value) });
      return s;
    });
    const input = page.locator(`${sel} .apx-dp-input`);
    await expect(input).toHaveValue('10/03/2026');
    await input.click();
    const popup = page.locator('.apx-datepicker-popup');
    await expect(popup).toBeVisible();
    await expect(popup.locator('.apx-dp-monthlabel')).toContainText('2026');
    await popup.locator('.apx-dp-day:not(.apx-dp-day-muted)', { hasText: /^20$/ }).click();
    await expect(popup).toHaveCount(0);
    const v = await page.evaluate(() => ed.getValue());
    expect(String(v instanceof Date ? v.toISOString() : v)).toContain('2026-03-2');
    await expect(input).toHaveValue('20/03/2026');
  });

  test('type time chỉ chọn giờ', async ({ page }) => {
    await page.evaluate(() => { window.ed = new ApexGridV2.DateBox(mount(), { type: 'time', value: '14:30' }); });
    expect(String(await page.evaluate(() => ed.getValue()))).toContain('14:30');
  });
});

test.describe('CheckBox, Switch, MultiSwitch, RadioGroup', () => {
  test('CheckBox click đổi giá trị', async ({ page }) => {
    const sel = await page.evaluate(() => { const s = mount(); window.ed = new ApexGridV2.CheckBox(s, { text: 'Đồng ý' }); return s; });
    await page.locator(sel).getByText('Đồng ý').click();   // input gốc bị ẩn, bấm vào nhãn
    expect(await page.evaluate(() => ed.getValue())).toBe(true);
    await page.locator(sel).getByText('Đồng ý').click();
    expect(await page.evaluate(() => ed.getValue())).toBe(false);
    await expect(page.locator(sel)).toContainText('Đồng ý');
  });

  test('Switch bật/tắt bằng click và phím Space', async ({ page }) => {
    const sel = await page.evaluate(() => { const s = mount(); window.ed = new ApexGridV2.Switch(s, { value: false }); return s; });
    const track = page.locator(`${sel} [class*="track"]`).first();
    await track.click();
    expect(await page.evaluate(() => ed.getValue())).toBe(true);
    await track.focus();
    await page.keyboard.press(' ');
    expect(await page.evaluate(() => ed.getValue())).toBe(false);
  });

  test('MultiSwitch chọn 1 trong nhiều', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.ed = new ApexGridV2.MultiSwitch(s, { options: [{ value: 'd', label: 'Ngày' }, { value: 'w', label: 'Tuần' }, { value: 'm', label: 'Tháng' }], value: 'd' });
      return s;
    });
    await page.locator(sel).getByText('Tháng').click();
    expect(await page.evaluate(() => ed.getValue())).toBe('m');
    await expect(page.locator(`${sel} .apx-ms-btn.apx-active`)).toHaveText('Tháng');
  });

  test('RadioGroup chọn & validate required', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.ed = new ApexGridV2.RadioGroup(s, {
        items: [{ value: 'a', text: 'Phương án A' }, { value: 'b', text: 'Phương án B' }],
        validationRules: [{ type: 'required', message: 'Chọn 1' }],
      });
      return s;
    });
    expect(JSON.stringify(await page.evaluate(() => ed.validate()))).toContain('Chọn 1');
    await page.locator(sel).getByText('Phương án B').click();
    expect(await page.evaluate(() => ed.getValue())).toBe('b');
  });
});

test.describe('TextArea, RangeSlider, DropDownBox, Lookup', () => {
  test('TextArea nhập nhiều dòng, đếm ký tự', async ({ page }) => {
    const sel = await page.evaluate(() => { const s = mount(); window.ed = new ApexGridV2.TextArea(s, { maxLength: 50, showCounter: true }); return s; });
    await page.locator(`${sel} textarea`).fill('dòng 1\ndòng 2');
    await page.locator(`${sel} textarea`).blur();
    expect(await page.evaluate(() => ed.getValue())).toBe('dòng 1\ndòng 2');
  });

  test('RangeSlider setValue giữ start ≤ end, kéo tay cầm', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount('div', 'width:400px;padding:20px');
      window.ed = new ApexGridV2.RangeSlider(s, { min: 0, max: 100, start: 20, end: 80, onValueChanged: e => log.push(e.value ?? e) });
      return s;
    });
    expect(await page.evaluate(() => ed.getValue())).toEqual({ start: 20, end: 80 });
    await page.evaluate(() => ed.setValue({ start: 30, end: 60 }));
    expect(await page.evaluate(() => ed.getValue())).toEqual({ start: 30, end: 60 });
    const handle = page.locator(`${sel} .apx-rs-handle-end`);
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    const v = await page.evaluate(() => ed.getValue());
    expect(v.end).toBeGreaterThan(60);
    expect(v.start).toBeLessThanOrEqual(v.end);
  });

  test('DropDownBox mở nội dung tuỳ biến, setValue', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      window.ed = new ApexGridV2.DropDownBox(s, {
        contentTemplate: (el, comp) => {
          const b = document.createElement('button');
          b.textContent = 'Chọn X'; b.id = 'ddb-pick';
          b.onclick = () => { comp.setValue('X'); comp.close(); };
          el.appendChild(b);
        },
      });
      return s;
    });
    await page.click(`${sel} .apx-ddb-toggle`);
    await expect(page.locator('.apx-ddb-popup')).toBeVisible();
    await page.click('#ddb-pick');
    expect(await page.evaluate(() => ed.getValue())).toBe('X');
    await expect(page.locator('.apx-ddb-popup')).toHaveCount(0);
  });

  test('Lookup nhiều lựa chọn qua dialog', async ({ page }) => {
    const sel = await page.evaluate(items => {
      const s = mount();
      window.ed = new ApexGridV2.Lookup(s, { dataSource: items, valueExpr: 'id', displayExpr: 'name', multiSelect: true, value: [] });
      return s;
    }, ITEMS);
    await page.click(`${sel} .apx-lookup-toggle`);
    const popup = page.locator('.apx-popup-overlay .apx-popup');
    await expect(popup).toBeVisible();
    await popup.getByText('Hà Nội').click();
    await popup.getByText('Cần Thơ').click();
    await popup.getByRole('button', { name: /xong|done|ok/i }).click();
    expect((await page.evaluate(() => ed.getValue())).map(Number).sort()).toEqual([1, 4]);
    await expect(page.locator(`${sel} .apx-lookup-input`)).toHaveValue(/Hà Nội.*Cần Thơ/);
  });
});
