// 內容登記處：每個內容檔都呼叫 CIM.block() 或 CIM.set()。
// Content registry: every content file calls CIM.block() or CIM.set().
(function (g) {
  var CIM = g.CIM = g.CIM || {};
  CIM.data = CIM.data || { blocks: {}, errors: [] };
  CIM.block = function (b) {
    if (!b || !b.id) { CIM.data.errors.push('CIM.block() called without an id'); return; }
    CIM.data.blocks[b.id] = b;
  };
  CIM.set = function (key, value) { CIM.data[key] = value; };
  // 記下內容檔的錯誤，頁面會顯示是哪個檔案 ｜ remember content-file errors so the page can name the file
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('error', function (e) {
      if (!e.filename) return;
      CIM.data.errors.push({ file: e.filename.replace(/^.*\/((blocks|content|site)\/[^/]+)$/, '$1'), msg: e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '') });
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
