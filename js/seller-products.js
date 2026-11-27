/* SORTED · seller: products (list, add / edit with photos, quick stock, delete) */
(function () {
  const esc = S.esc, V = S.V, r2 = (n) => Math.round(Number(n) * 100) / 100;
  const UNITS = ['piece', 'kg', 'g', 'litre', 'ml', 'dozen', 'pack', 'box', 'plate', 'serving', 'metre', 'pair', 'set'];
  let PL = null, PF = null; // list state, form state

  /* small bottom-sheet form. onSubmit(form) resolves true to close the sheet. */
  S.formSheet = (o) => {
    const sh = S.openSheet('<h2>' + esc(o.title) + '</h2>' + (o.text ? '<p class="muted small">' + esc(o.text) + '</p>' : '') + '<form novalidate class="mt-12">' + o.body + '<div class="actions"><button type="button" class="btn btn-soft" data-s="no">Cancel</button><button class="btn ' + (o.danger ? 'btn-danger' : '') + '" type="submit">' + esc(o.ok || 'Save') + '</button></div></form>', {
      onMount: (el) => {
        const f = el.querySelector('form');
        el.querySelector('[data-s=no]').onclick = () => S.closeSheet(sh);
        if (o.mount) o.mount(f, sh);
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          await S.busy(S.submitBtn(f), async () => { try { if (await o.onSubmit(f)) S.closeSheet(sh, o.after); } catch (err) { S.fail(err); } });
        });
      }
    });
    return sh;
  };

  /* ---------- list ---------- */
  const stockBadge = (p) => !p.is_available ? '<span class="badge">Hidden</span>' : p.stock_quantity < 1 ? '<span class="badge b-rejected">Out of stock</span>' : p.stock_quantity <= 5 ? '<span class="badge b-pending">Only ' + p.stock_quantity + ' left</span>' : '<span class="badge b-completed">' + p.stock_quantity + ' in stock</span>';
  const FL = [['all', 'All', () => true], ['in', 'In stock', (p) => p.is_available && p.stock_quantity > 0], ['out', 'Out of stock', (p) => p.stock_quantity < 1], ['hidden', 'Hidden', (p) => !p.is_available]];
  const row = (p) => '<div class="card prow"><button class="thumb" data-go="/s/product/' + p.id + '/edit" aria-label="Edit ' + esc(p.name) + '">' + (p.image_url ? S.img(p.image_url, p.name) : S.icon('image')) + '</button>' +
    '<div class="grow"><button class="semi small clamp2" style="text-align:left" data-go="/s/product/' + p.id + '/edit">' + esc(p.name) + '</button>' +
    '<div class="small"><b>' + S.money(p.price) + '</b> <span class="xs muted">/ ' + esc(p.unit) + '</span>' + (p.mrp && Number(p.mrp) > Number(p.price) ? ' <s class="xs muted">' + S.money(p.mrp) + '</s>' : '') + '</div>' +
    '<div class="row gap-8 mt-4 wrap">' + stockBadge(p) + (PL.biz.length > 1 && !PL.cur ? '<span class="xs muted truncate">' + esc((PL.biz.find((b) => b.id === p.business_id) || {}).name || '') + '</span>' : '') + '</div></div>' +
    '<div class="side"><label class="switch"><input type="checkbox" data-chg="p-avail" data-id="' + p.id + '" aria-label="Visible to customers" ' + (p.is_available ? 'checked' : '') + '><i></i></label><button class="btn btn-soft btn-sm" data-act="p-stock" data-id="' + p.id + '">Stock</button></div></div>';
  const paintList = () => {
    const q = PL.q.trim().toLowerCase(), fl = FL.find((x) => x[0] === PL.f)[2];
    const list = PL.prods.filter((p) => fl(p) && (!q || p.name.toLowerCase().includes(q)));
    S.$('#plist').innerHTML = list.length ? '<div class="stack">' + list.map(row).join('') + '</div>' : '<p class="muted center mt-24">No products match.</p>';
    S.$$('#pfl .chip').forEach((b) => b.classList.toggle('on', b.dataset.f === PL.f));
  };
  S.route('/s/products', { mode: 'seller', tab: 'products', title: 'Products', async render(c) {
    c.skeleton(S.topbar({ title: 'Products', back: false }) + S.skelList(5, 92));
    const biz = await S.myBiz();
    if (c.q.b && biz.some((b) => b.id === c.q.b)) S.ls.set('sbiz', c.q.b);
    const cur = biz.some((b) => b.id === S.ls.get('sbiz')) ? S.ls.get('sbiz') : '';
    const ids = cur ? [cur] : biz.map((b) => b.id);
    const prods = ids.length ? await S.select('products', { in: { business_id: ids }, order: ['created_at', false] }) : [];
    await S.withImages(prods);
    if (!c.alive()) return;
    PL = { prods, biz, cur, f: PL && PL.cur === cur ? PL.f : 'all', q: '' };
    if (!biz.length) return c.paint(S.topbar({ title: 'Products', back: false }) + S.noBiz('Create a business first, then you can add products to it.'));
    const add = '/s/product/new' + (cur ? '?b=' + cur : '');
    c.paint(S.topbar({ title: 'Products', back: false, actions: '<button class="btn btn-sm" data-go="' + add + '">' + S.icon('plus', 'sm') + ' Add</button>' }) +
      (!prods.length ? S.empty('box', 'No products yet', 'Add your first product so customers can start ordering.', '<button class="btn mt-8" data-go="' + add + '">' + S.icon('plus') + ' Add product</button>')
        : '<div class="pad" style="padding-bottom:0">' + S.bizPicker(biz, cur, 'prod-biz') + '<input class="input ' + (biz.length > 1 ? 'mt-8' : '') + '" type="search" data-in="p-search" placeholder="Search your products" aria-label="Search your products"></div>' +
          '<div class="otabs" id="pfl" style="top:56px">' + FL.map((x) => '<button class="chip ' + (PL.f === x[0] ? 'on' : '') + '" data-act="p-filter" data-f="' + x[0] + '">' + x[1] + '<span class="n">' + prods.filter(x[2]).length + '</span></button>').join('') + '</div><div class="pad" id="plist"></div>'));
    if (prods.length) paintList();
  } });
  S.chg('prod-biz', (el) => { S.ls.set('sbiz', el.value); S.render({ silent: true }); });
  S.act('p-filter', (el) => { PL.f = el.dataset.f; paintList(); });
  S.inp('p-search', (el) => { PL.q = el.value; paintList(); });
  S.chg('p-avail', async (el) => {
    const on = el.checked, p = PL.prods.find((x) => x.id === el.dataset.id); el.disabled = true;
    try { await S.update('products', { is_available: on }, { id: el.dataset.id }); p.is_available = on; S.ok(on ? 'Product is visible to customers' : 'Product hidden from customers'); paintList(); }
    catch (e) { el.checked = !on; S.fail(e); } finally { el.disabled = false; }
  });
  S.act('p-stock', (el) => {
    const p = PL.prods.find((x) => x.id === el.dataset.id); if (!p) return;
    S.formSheet({ title: 'Update stock', text: p.name, ok: 'Save stock', body: '<div class="field"><label>Quantity in stock (' + esc(p.unit) + ')</label><div class="row gap-8"><button type="button" class="btn btn-soft" data-act="stk" data-d="-1" aria-label="Decrease">' + S.icon('minus') + '</button><input class="input" name="stock" type="number" inputmode="numeric" min="0" step="1" value="' + p.stock_quantity + '" style="text-align:center"><button type="button" class="btn btn-soft" data-act="stk" data-d="1" aria-label="Increase">' + S.icon('plus') + '</button></div></div>',
      onSubmit: async (f) => {
        const d = S.validate(f, { stock: [V.int('a stock quantity', 0, 1000000)] }); if (!d) return false;
        const row2 = await S.update('products', { stock_quantity: parseInt(d.stock, 10) }, { id: p.id });
        p.stock_quantity = row2.stock_quantity; S.ok('Stock updated'); return true;
      }, after: () => { if (PL && S.$('#plist')) paintList(); } });
  });
  S.act('stk', (el) => { const i = el.closest('form').elements.stock; i.value = Math.max(0, (parseInt(i.value, 10) || 0) + Number(el.dataset.d)); });

  /* ---------- product form ---------- */
  const imgsHtml = () => '<div class="imgs">' + PF.imgs.map((m, i) => '<div class="im">' + S.img(m.preview || m.url, '') + '<button type="button" data-act="p-img-del" data-i="' + i + '" aria-label="Remove photo">' + S.icon('x') + '</button>' +
    (i === 0 ? '<span class="cvtag">Cover</span>' : '<button type="button" class="cvbtn" data-act="p-img-cover" data-i="' + i + '">Cover</button>') + '</div>').join('') +
    (PF.imgs.length < 6 ? '<button type="button" class="add" data-act="p-img-add" aria-label="Add photos">' + S.icon('camera') + '</button>' : '') + '</div><div class="hint mt-8">' + PF.imgs.length + ' of 6 photos. The first photo is the cover shown to customers.</div>';
  const topOptions = (bizId, sel) => {
    const mine = PF.bc[bizId] || new Set(), tops = PF.cats.tops, a = tops.filter((k) => mine.has(k.id)), b = tops.filter((k) => !mine.has(k.id));
    const opt = (k) => '<option value="' + k.id + '" ' + (k.id === sel ? 'selected' : '') + '>' + esc(k.name) + '</option>';
    return '<option value="">Choose a category</option>' + (a.length ? '<optgroup label="Your business categories">' + a.map(opt).join('') + '</optgroup><optgroup label="Other categories">' + b.map(opt).join('') + '</optgroup>' : tops.map(opt).join(''));
  };
  const subOptions = (topId, sel) => '<option value="">None</option>' + (PF.cats.subs[topId] || []).map((k) => '<option value="' + k.id + '" ' + (k.id === sel ? 'selected' : '') + '>' + esc(k.name) + '</option>').join('');

  const productScreen = async (c, id) => {
    c.skeleton(S.topbar({ title: id ? 'Edit product' : 'Add product' }) + S.skelList(4, 90));
    const [biz, cats] = await Promise.all([S.myBiz(), S.loadCats()]);
    const p = id ? await S.select('products', { eq: { id }, one: true }) : {};
    const bc = biz.length ? await S.select('business_categories', { in: { business_id: biz.map((b) => b.id) } }) : [];
    if (!c.alive()) return;
    if (!biz.length) return c.paint(S.topbar({ title: 'Add product', back: '/s/products' }) + S.noBiz('You need a business before you can add products.'));
    if (id && (!p || !biz.some((b) => b.id === p.business_id))) return c.paint(S.topbar({ title: 'Product', back: '/s/products' }) + S.empty('box', 'Product not found', 'It may have been deleted.', '<button class="btn mt-8" data-go="/s/products">Back to products</button>'));
    const images = id ? await S.select('product_images', { eq: { product_id: id }, order: [['position'], ['created_at']] }) : [];
    if (!c.alive()) return;
    const stored = S.ls.get('sbiz'), bizId = id ? p.business_id : (biz.some((b) => b.id === c.q.b) ? c.q.b : biz.some((b) => b.id === stored) ? stored : biz[0].id);
    const catRow = id && p.category_id ? cats.byId[p.category_id] : null, top = catRow ? (catRow.parent_id || catRow.id) : '', sub = catRow && catRow.parent_id ? catRow.id : '';
    PF = { id, cats, bc: {}, imgs: images.map((i) => ({ id: i.id, url: i.url, path: i.storage_path, pos: i.position })), removed: [] };
    bc.forEach((x) => { (PF.bc[x.business_id] = PF.bc[x.business_id] || new Set()).add(x.category_id); });
    c.paint(S.topbar({ title: id ? 'Edit product' : 'Add product', back: '/s/products', actions: id ? '<button class="ibtn" data-act="p-del" aria-label="Delete product">' + S.icon('trash') + '</button>' : '' }) +
      '<form class="pad" data-form="product" novalidate><div class="label">Photos</div><div class="mt-8" id="pimgs" style="margin-bottom:16px">' + imgsHtml() + '</div>' +
      (id || biz.length === 1 ? '<input type="hidden" name="business_id" value="' + bizId + '"><div class="notice info" style="margin-bottom:14px">' + S.icon('store') + '<span>' + esc((biz.find((b) => b.id === bizId) || {}).name) + '</span></div>'
        : '<div class="field"><label>Business</label><select class="select" name="business_id" data-chg="p-biz">' + biz.map((b) => '<option value="' + b.id + '" ' + (b.id === bizId ? 'selected' : '') + '>' + esc(b.name) + '</option>').join('') + '</select></div>') +
      '<div class="field"><label>Product name</label><input class="input" name="name" maxlength="120" value="' + esc(p.name || '') + '" placeholder="e.g. Basmati rice, 5 kg"></div>' +
      '<div class="field"><label>Category</label><select class="select" name="cat" data-chg="p-cat">' + topOptions(bizId, top) + '</select></div>' +
      '<div class="field"><label>Subcategory <span class="muted xs">(optional)</span></label><select class="select" name="sub">' + subOptions(top, sub) + '</select><button type="button" class="link small" data-act="p-addsub" style="text-align:left">Cannot find it? Add a subcategory</button></div>' +
      '<div class="field"><label>Description <span class="muted xs">(optional)</span></label><textarea class="textarea" name="description" maxlength="2000" placeholder="Size, brand, ingredients, anything customers should know">' + esc(p.description || '') + '</textarea></div>' +
      '<div class="row2"><div class="field"><label>Selling price (₹)</label><input class="input" name="price" type="number" inputmode="decimal" min="0" step="0.01" value="' + (p.price == null ? '' : p.price) + '"></div><div class="field"><label>MRP (₹) <span class="muted xs">optional</span></label><input class="input" name="mrp" type="number" inputmode="decimal" min="0" step="0.01" value="' + (p.mrp == null ? '' : p.mrp) + '"></div></div>' +
      '<div class="row2"><div class="field"><label>Sold per</label><input class="input" name="unit" list="units" maxlength="30" value="' + esc(p.unit || 'piece') + '"><datalist id="units">' + UNITS.map((u) => '<option value="' + u + '">').join('') + '</datalist></div><div class="field"><label>Stock quantity</label><input class="input" name="stock" type="number" inputmode="numeric" min="0" step="1" value="' + (p.stock_quantity == null ? '' : p.stock_quantity) + '"></div></div>' +
      '<label class="row between" style="margin:4px 0 18px"><span><span class="semi">Available to customers</span><span class="xs muted" style="display:block">Turn off to hide it without deleting</span></span><span class="switch"><input type="checkbox" name="is_available" ' + (p.is_available === false ? '' : 'checked') + '><i></i></span></label>' +
      '<button class="btn btn-block" type="submit">' + (id ? 'Save changes' : 'Add product') + '</button></form>');
  };
  S.route('/s/product/new', { mode: 'seller', tab: 'products', nav: false, title: 'Add product', render: (c) => productScreen(c, null) });
  S.route('/s/product/:id/edit', { mode: 'seller', tab: 'products', nav: false, title: 'Edit product', render: (c) => productScreen(c, c.params.id) });

  S.chg('p-biz', (el) => { const f = el.form; f.elements.cat.innerHTML = topOptions(el.value, ''); f.elements.sub.innerHTML = subOptions('', ''); });
  S.chg('p-cat', (el) => { el.form.elements.sub.innerHTML = subOptions(el.value, ''); });
  S.act('p-img-add', async () => {
    const left = 6 - PF.imgs.length; if (left < 1) return S.bad('You can add up to 6 photos per product');
    let files = (await S.pickImages(true)).filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    if (!files.length) return S.bad('Please choose JPG, PNG or WebP photos');
    if (files.length > left) { S.bad('Only ' + left + ' more photo' + (left === 1 ? '' : 's') + ' can be added'); files = files.slice(0, left); }
    files.forEach((f) => PF.imgs.push({ file: f, preview: URL.createObjectURL(f) }));
    S.$('#pimgs').innerHTML = imgsHtml();
  });
  S.act('p-img-del', (el) => { const [m] = PF.imgs.splice(Number(el.dataset.i), 1); if (m.id) PF.removed.push(m); if (m.preview) URL.revokeObjectURL(m.preview); S.$('#pimgs').innerHTML = imgsHtml(); });
  S.act('p-img-cover', (el) => { const [m] = PF.imgs.splice(Number(el.dataset.i), 1); PF.imgs.unshift(m); S.$('#pimgs').innerHTML = imgsHtml(); });
  S.act('p-addsub', (el) => {
    const f0 = el.closest('form'), topId = f0.elements.cat.value;
    if (!topId) return S.bad('Choose a category first');
    S.formSheet({ title: 'Add a subcategory', text: 'It will appear under ' + PF.cats.byId[topId].name + ' for everyone.', ok: 'Add', body: '<div class="field"><label>Subcategory name</label><input class="input" name="name" maxlength="60" placeholder="e.g. Organic" autofocus></div>',
      onSubmit: async (f) => {
        const d = S.validate(f, { name: [V.req('Name'), V.min(2, 'Name'), V.max(60, 'Name')] }); if (!d) return false;
        try { var row2 = await S.insert('product_categories', { name: d.name, parent_id: topId }); }
        catch (e) { if (e.code === '23505') { S.setErr(f, 'name', 'That subcategory already exists. Pick it from the list.'); return false; } throw e; }
        S.cache.cats = null; PF.cats = await S.loadCats();
        if (f0.isConnected && f0.elements.cat.value === topId) f0.elements.sub.innerHTML = subOptions(topId, row2.id);
        S.ok('Subcategory added'); return true;
      } });
  });

  S.sub('product', async (f) => {
    const d = S.validate(f, {
      name: [V.req('Product name'), V.min(2, 'Name'), V.max(120, 'Name')], cat: [V.req('Category')],
      price: [V.num('a selling price', 0.01, 10000000)],
      mrp: [(v, all) => (!v ? null : isNaN(Number(v)) ? 'Enter a valid MRP' : Number(v) < Number(all.price) ? 'MRP cannot be lower than the selling price' : Number(v) > 10000000 ? 'MRP is too large' : null)],
      unit: [V.req('Unit'), V.max(30, 'Unit')], stock: [V.int('a stock quantity', 0, 1000000)], description: [V.max(2000, 'Description')]
    });
    if (!d) return;
    const row2 = { category_id: d.sub || d.cat, name: d.name, description: d.description || null, price: r2(d.price), mrp: d.mrp ? r2(d.mrp) : null, unit: d.unit, stock_quantity: parseInt(d.stock, 10), is_available: d.is_available };
    await S.busy(S.submitBtn(f), async () => {
      let id = PF.id, failed = 0;
      try {
        if (id) await S.update('products', row2, { id });
        else id = (await S.insert('products', Object.assign({ business_id: d.business_id }, row2))).id;
      } catch (e) { return S.fail(e); }
      try {
        for (const m of PF.removed) await S.remove('product_images', { id: m.id });
        S.removeFiles(PF.removed.map((m) => m.path || S.pathFromUrl(m.url))); PF.removed = [];
        for (let i = 0; i < PF.imgs.length; i++) {
          const m = PF.imgs[i];
          if (m.file) {
            try { const up = await S.upload(m.file, 'product', 1280); const saved = await S.insert('product_images', { product_id: id, url: up.url, storage_path: up.path, position: i }); Object.assign(m, { id: saved.id, url: up.url, path: up.path, file: null, pos: i }); }
            catch (e) { console.error(e); failed++; }
          } else if (m.pos !== i) { await S.update('product_images', { position: i }, { id: m.id }); m.pos = i; }
        }
        PF.imgs = PF.imgs.filter((m) => !m.file);
      } catch (e) { return S.fail(e); }
      if (failed) { S.bad('Product saved, but ' + S.plural(failed, 'photo') + ' could not be uploaded. Try adding them again.'); if (!PF.id) S.go('/s/product/' + id + '/edit', { replace: true }); return; }
      S.ls.set('sbiz', d.business_id);
      S.ok(PF.id ? 'Product saved' : 'Product added'); S.back('/s/products');
    });
  });
  S.act('p-del', async () => {
    if (!(await S.confirm({ title: 'Delete this product?', text: 'It will be removed from your shop. Past orders keep their details.', ok: 'Delete product', danger: true }))) return;
    const paths = PF.imgs.concat(PF.removed).map((m) => m.path || S.pathFromUrl(m.url));
    await S.remove('products', { id: PF.id }); S.removeFiles(paths);
    S.ok('Product deleted'); S.back('/s/products');
  });
})();
