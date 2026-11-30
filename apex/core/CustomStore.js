/**
 * ApexGrid v2.0 — CustomStore.js
 * Store CRUD tùy biến, phỏng theo DevExpress.data.CustomStore (JS SDK):
 * bạn tự viết load/insert/update/remove — gọi API/axios/$.ajax bất kỳ cách
 * nào, trả về giá trị thường hoặc Promise — ApexGrid tự gọi đúng lúc và tự
 * đồng bộ UI (loading overlay, thoát edit mode, toast lỗi qua onError...).
 *
 * Ví dụ:
 *   const store = new CustomStore({
 *     key: 'id',
 *     load: (loadOptions) => fetch('/api/users?' + new URLSearchParams({
 *       skip: loadOptions.skip, take: loadOptions.take
 *     })).then(r => r.json()),               // trả [] hoặc {data, totalCount}
 *     insert: (values) => fetch('/api/users', {
 *       method: 'POST', body: JSON.stringify(values)
 *     }).then(r => r.json()),                 // trả object đã tạo (có id thật)
 *     update: (key, values) => fetch(`/api/users/${key}`, {
 *       method: 'PUT', body: JSON.stringify(values)
 *     }),
 *     remove: (key) => fetch(`/api/users/${key}`, { method: 'DELETE' }),
 *   });
 *
 *   new ApexGrid('#grid', { dataSource: { store }, keyField: 'id', columns:[...] });
 */
export class CustomStore {
  constructor(options = {}) {
    this.key    = options.key || 'id';
    this._load   = typeof options.load   === 'function' ? options.load   : null;
    this._insert = typeof options.insert === 'function' ? options.insert : null;
    this._update = typeof options.update === 'function' ? options.update : null;
    this._remove = typeof options.remove === 'function' ? options.remove : null;
  }

  /**
   * @param {object} loadOptions { skip, take, search|searchValue, filter, sort }
   * @returns {Promise<Array|{data:Array, totalCount:number}>}
   */
  load(loadOptions) {
    if (!this._load) return Promise.resolve({ data: [], totalCount: 0 });
    return Promise.resolve(this._load(loadOptions));
  }

  insert(values) {
    if (!this._insert) return Promise.reject(new Error('CustomStore: insert() chưa được khai báo'));
    return Promise.resolve(this._insert(values));
  }

  update(key, values) {
    if (!this._update) return Promise.reject(new Error('CustomStore: update() chưa được khai báo'));
    return Promise.resolve(this._update(key, values));
  }

  remove(key) {
    if (!this._remove) return Promise.reject(new Error('CustomStore: remove() chưa được khai báo'));
    return Promise.resolve(this._remove(key));
  }
}
