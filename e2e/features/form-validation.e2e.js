// @ts-check
/**
 * ApexForm (layout, getData/setData, validate, summary, cascade, reset,
 * disabled), ValidationSummary, ValidationEngine (mọi loại rule).
 */
const { test, expect } = require('./_helpers');

test.describe('ApexForm', () => {
  const makeForm = page => page.evaluate(() => {
    const s = mount();
    window.form = new ApexGridV2.ApexForm(s, {
      colCount: 2,
      showValidationSummary: true,
      formData: { fullName: 'An', email: '', age: 30, active: true, joinDate: '2024-01-15' },
      items: [
        { dataField: 'fullName', label: 'Họ tên', editorType: 'TextBox', validationRules: [{ type: 'required', message: 'Nhập họ tên' }] },
        { dataField: 'email', label: 'Email', editorType: 'TextBox', validationRules: [{ type: 'required', message: 'Nhập email' }, { type: 'email', message: 'Email sai' }] },
        { dataField: 'age', label: 'Tuổi', editorType: 'NumberBox', validationRules: [{ type: 'min', min: 18, message: 'Từ 18 tuổi' }] },
        { dataField: 'active', label: 'Đang làm', editorType: 'CheckBox' },
        { dataField: 'joinDate', label: 'Ngày vào', editorType: 'DateBox' },
      ],
    });
    return s;
  });

  test('render đủ field, getData lấy dữ liệu ban đầu', async ({ page }) => {
    const sel = await makeForm(page);
    await expect(page.locator(sel)).toContainText('Họ tên');
    await expect(page.locator(sel)).toContainText('Email');
    const data = await page.evaluate(() => form.getData());
    expect(data).toMatchObject({ fullName: 'An', age: 30, active: true });
  });

  test('validate báo lỗi, hiện tóm tắt lỗi; sửa xong thì hợp lệ', async ({ page }) => {
    const sel = await makeForm(page);
    let r = await page.evaluate(() => form.validate());
    expect(r.isValid).toBe(false);
    expect(JSON.stringify(r.errors)).toContain('Nhập email');
    await expect(page.locator(`${sel} .apx-form-summary`)).toContainText('Nhập email');

    await page.evaluate(() => form.getEditor('email').setValue('sai-dinh-dang'));
    r = await page.evaluate(() => form.validate());
    expect(JSON.stringify(r.errors)).toContain('Email sai');

    await page.evaluate(() => { form.getEditor('email').setValue('an@example.com'); form.getEditor('age').setValue(10); });
    r = await page.evaluate(() => form.validate());
    expect(JSON.stringify(r.errors)).toContain('Từ 18 tuổi');

    await page.evaluate(() => form.getEditor('age').setValue(20));
    r = await page.evaluate(() => form.validate());
    expect(r.isValid).toBe(true);
  });

  test('gõ vào editor cập nhật getData; setData; reset; setDisabled', async ({ page }) => {
    const sel = await makeForm(page);
    const input = page.locator(sel).locator('input.apx-input').first();
    await input.fill('Bình');
    await input.blur();
    expect((await page.evaluate(() => form.getData())).fullName).toBe('Bình');
    await page.evaluate(() => form.setData({ fullName: 'Chi', email: 'c@x.vn' }));
    expect(await page.evaluate(() => form.getEditor('fullName').getValue())).toBe('Chi');
    // setData gộp: field không truyền vẫn còn trong getData()
    expect(await page.evaluate(() => form.getData())).toMatchObject({ fullName: 'Chi', email: 'c@x.vn', age: 30, active: true });
    await page.evaluate(() => form.reset());
    // reset trả cả getData() lẫn editor về dữ liệu ban đầu
    expect(await page.evaluate(() => form.getData())).toMatchObject({ fullName: 'An', email: '', age: 30 });
    expect(await page.evaluate(() => form.getEditor('fullName').getValue())).toBe('An');
    await page.evaluate(() => form.setDisabled(true));
    await expect(input).toBeDisabled();
  });

  test('cascade ComboBox: chọn tỉnh → nạp danh sách huyện', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const s = mount();
      const districts = { 1: [{ id: 11, name: 'Ba Đình' }, { id: 12, name: 'Cầu Giấy' }], 2: [{ id: 21, name: 'Hải Châu' }] };
      window.form = new ApexGridV2.ApexForm(s, {
        formData: { province: null, district: null },
        items: [
          { dataField: 'province', label: 'Tỉnh', editorType: 'ComboBox',
            editorOptions: { dataSource: [{ id: 1, name: 'Hà Nội' }, { id: 2, name: 'Đà Nẵng' }], valueExpr: 'id', displayExpr: 'name' },
            onValueChanged: async ({ value, component }) => {
              component.getEditor('district').setValue(null, true);
              await component.getEditor('district').setDataSource(districts[value] || []);
              component.getEditor('district').setDisabled(!value);
            } },
          { dataField: 'district', label: 'Huyện', editorType: 'ComboBox',
            editorOptions: { dataSource: [], valueExpr: 'id', displayExpr: 'name', disabled: true } },
        ],
      });
      return s;
    });
    const combos = page.locator(`${sel} .apx-cb-trigger`);
    await combos.nth(0).click();
    await page.locator(`${sel} .apx-dropdown:visible .apx-dd-item`, { hasText: 'Hà Nội' }).click();
    await combos.nth(1).click();
    const items = page.locator(`${sel} .apx-dropdown:visible .apx-dd-item`);
    await expect(items).toHaveText(['Ba Đình', 'Cầu Giấy']);
    await items.nth(1).click();
    expect(await page.evaluate(() => form.getData())).toMatchObject({ province: 1, district: 12 });
  });
});

test.describe('ValidationSummary', () => {
  test('gom lỗi từ nhiều editor, bấm lỗi → onErrorClick', async ({ page }) => {
    const sel = await page.evaluate(() => {
      const a = new ApexGridV2.TextBox(mount(), { validationRules: [{ type: 'required', message: 'Thiếu tên' }] });
      const b = new ApexGridV2.TextBox(mount(), { validationRules: [{ type: 'email', message: 'Email sai' }] });
      b.setValue('x');
      const s = mount();
      window.summary = new ApexGridV2.ValidationSummary(s, { onErrorClick: f => log.push(f) });
      summary.registerEditor('name', a, 'Tên');
      summary.registerEditor('email', b, 'Email');
      return s;
    });
    expect(await page.evaluate(() => summary.validateAll())).toBe(false);
    await expect(page.locator(sel)).toContainText('Thiếu tên');
    await expect(page.locator(sel)).toContainText('Email sai');
    await page.locator(sel).getByText('Thiếu tên').click();
    expect(await page.evaluate(() => log)).toContain('name');
    await page.evaluate(() => summary.clear());
    expect(await page.evaluate(() => summary.isValid())).toBe(true);
    await page.evaluate(() => summary.setErrors({ code: ['Mã trùng'] }));
    await expect(page.locator(sel)).toContainText('Mã trùng');
  });
});

test.describe('ValidationEngine', () => {
  test('mọi loại rule', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const v = new ApexGridV2.ValidationEngine({
        name:  [{ type: 'required' }, { type: 'minLength', min: 3 }, { type: 'maxLength', max: 5 }],
        age:   [{ type: 'min', min: 18 }, { type: 'max', max: 60 }],
        code:  [{ type: 'pattern', regex: /^[A-Z]+$/, message: 'Chỉ chữ hoa' }],
        email: [{ type: 'email' }],
        phone: [{ type: 'phone' }],
        pass2: [{ type: 'compare', field: 'pass', op: '=', message: 'Không khớp' }],
        user:  [{ type: 'custom', validator: async v => v !== 'admin' || 'Đã tồn tại' }],
      });
      const bad = await v.validate({ name: 'ab', age: 70, code: 'abc', email: 'x@', phone: '12', pass: 'a', pass2: 'b', user: 'admin' });
      const good = await v.validate({ name: 'abcd', age: 30, code: 'ABC', email: 'a@b.vn', phone: '0912345678', pass: 'a', pass2: 'a', user: 'an' });
      const one = await v.validateField('name', '');
      return { bad, good, one };
    });
    expect(r.good).toEqual({ isValid: true, errors: {} });
    expect(r.bad.isValid).toBe(false);
    expect(Object.keys(r.bad.errors).sort()).toEqual(['age', 'code', 'email', 'name', 'pass2', 'phone', 'user']);
    expect(JSON.stringify(r.bad.errors)).toContain('Chỉ chữ hoa');
    expect(JSON.stringify(r.bad.errors)).toContain('Đã tồn tại');
    expect(r.one.isValid).toBe(false);
  });
});
