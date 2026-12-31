import { CATEGORIES, PRODUCTS } from './data/products.js';

const THEME_STORAGE_KEY = 'atelier-theme';
const CART_STORAGE_KEY = 'atelier-cart';
const FREE_SHIPPING_THRESHOLD = 100;
const FLAT_SHIPPING_RATE = 8;
const MAX_ITEM_QTY = 99;
const TOAST_DURATION_MS = 2600;
const MAX_VISIBLE_TOASTS = 3;
const SVG_NS = 'http://www.w3.org/2000/svg';

const VALID_SORTS = new Set(['featured', 'price-asc', 'price-desc', 'rating-desc']);
const VALID_CATEGORIES = new Set(CATEGORIES.map((category) => category.id));
const CATEGORY_LABELS = new Map(CATEGORIES.map((category) => [category.id, category.label]));
const PRODUCTS_BY_ID = new Map(PRODUCTS.map((product) => [product.id, product]));

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const state = {
  search: '',
  category: 'all',
  sort: 'featured',
  /** @type {Array<{ id: string, qty: number }>} */
  cart: [],
};

/** @type {Map<HTMLElement, number>} */
const toastTimers = new Map();
let resultsStatusTimer;

/** @type {Record<string, HTMLElement | null>} */
let els = {};

function formatCurrency(amount) {
  return currencyFormatter.format(amount);
}

function readStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function loadThemePreference() {
  const saved = readStorage(THEME_STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') {
    return saved;
  }
  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'dark' : 'light';
}

function applyTheme(theme, { persist = true } = {}) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = normalized;

  if (els.themeToggle) {
    const isDark = normalized === 'dark';
    els.themeToggle.setAttribute('aria-pressed', String(isDark));
  }

  if (persist) {
    writeStorage(THEME_STORAGE_KEY, normalized);
  }
}

function loadCart() {
  const raw = readStorage(CART_STORAGE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const merged = new Map();
    let sanitized = false;
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') {
        sanitized = true;
        continue;
      }
      const id = typeof entry.id === 'string' ? entry.id : '';
      if (!PRODUCTS_BY_ID.has(id)) {
        sanitized = true;
        continue;
      }

      if (typeof entry.qty !== 'number' || !Number.isFinite(entry.qty)) {
        sanitized = true;
        continue;
      }
      const qty = Math.floor(entry.qty);
      if (qty < 1) {
        sanitized = true;
        continue;
      }

      const nextQty = Math.min(MAX_ITEM_QTY, (merged.get(id) ?? 0) + qty);
      if (merged.has(id) || qty > MAX_ITEM_QTY || qty !== entry.qty) {
        sanitized = true;
      }
      merged.set(id, nextQty);
    }

    const result = Array.from(merged, ([id, qty]) => ({ id, qty }));
    if (sanitized) {
      writeStorage(CART_STORAGE_KEY, JSON.stringify(result));
    }
    return result;
  } catch {
    return [];
  }
}

function saveCart() {
  writeStorage(CART_STORAGE_KEY, JSON.stringify(state.cart));
}

function createSvgElement(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, String(value));
  }
  return node;
}

function createIconNodes(icon, accent) {
  const strokeAttrs = {
    stroke: accent,
    'stroke-width': 3.5,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    fill: 'none',
  };
  const softFill = { fill: '#FFFFFF', 'fill-opacity': '0.58' };

  switch (icon) {
    case 'shirt':
      return [
        createSvgElement('path', {
          d: 'M86 52 L104 42 C110 52 130 52 136 42 L154 52 L176 74 L158 92 L148 82 L148 136 L92 136 L92 82 L82 92 L64 74 Z',
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('path', { d: 'M106 46 C113 56 127 56 134 46', ...strokeAttrs }),
      ];
    case 'jacket':
      return [
        createSvgElement('path', {
          d: 'M84 48 L104 40 L120 56 L136 40 L156 48 L178 82 L160 94 L150 78 L150 138 L90 138 L90 78 L80 94 L62 82 Z',
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('line', { x1: 120, y1: 56, x2: 120, y2: 138, ...strokeAttrs }),
        createSvgElement('rect', { x: 98, y: 100, width: 14, height: 18, rx: 3, ...strokeAttrs }),
        createSvgElement('rect', { x: 128, y: 100, width: 14, height: 18, rx: 3, ...strokeAttrs }),
      ];
    case 'mug':
      return [
        createSvgElement('path', {
          d: 'M82 68 H148 V116 C148 128 138 136 126 136 H104 C92 136 82 128 82 116 Z',
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('path', {
          d: 'M148 78 H160 C170 78 176 86 176 96 C176 106 170 114 160 114 H148',
          ...strokeAttrs,
        }),
        createSvgElement('path', { d: 'M104 54 C104 46 110 46 110 38', ...strokeAttrs }),
        createSvgElement('path', { d: 'M124 54 C124 46 130 46 130 38', ...strokeAttrs }),
      ];
    case 'lamp':
      return [
        createSvgElement('polygon', {
          points: '88,46 152,46 168,94 72,94',
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('line', { x1: 106, y1: 46, x2: 96, y2: 94, ...strokeAttrs }),
        createSvgElement('line', { x1: 120, y1: 46, x2: 120, y2: 94, ...strokeAttrs }),
        createSvgElement('line', { x1: 134, y1: 46, x2: 144, y2: 94, ...strokeAttrs }),
        createSvgElement('line', { x1: 120, y1: 94, x2: 120, y2: 132, ...strokeAttrs }),
        createSvgElement('line', { x1: 96, y1: 132, x2: 144, y2: 132, ...strokeAttrs }),
      ];
    case 'notebook':
      return [
        createSvgElement('rect', {
          x: 80,
          y: 42,
          width: 80,
          height: 98,
          rx: 8,
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('line', { x1: 96, y1: 42, x2: 96, y2: 140, ...strokeAttrs }),
        createSvgElement('line', { x1: 112, y1: 70, x2: 144, y2: 70, ...strokeAttrs }),
        createSvgElement('line', { x1: 112, y1: 86, x2: 144, y2: 86, ...strokeAttrs }),
        createSvgElement('line', { x1: 112, y1: 102, x2: 134, y2: 102, ...strokeAttrs }),
      ];
    case 'tray':
      return [
        createSvgElement('rect', {
          x: 56,
          y: 68,
          width: 128,
          height: 54,
          rx: 14,
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('rect', {
          x: 68,
          y: 78,
          width: 104,
          height: 34,
          rx: 8,
          ...strokeAttrs,
        }),
        createSvgElement('line', { x1: 126, y1: 78, x2: 126, y2: 112, ...strokeAttrs }),
        createSvgElement('circle', { cx: 96, cy: 95, r: 6, ...strokeAttrs }),
      ];
    case 'tote':
      return [
        createSvgElement('path', {
          d: 'M78 72 H162 L170 138 H70 Z',
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('path', {
          d: 'M98 72 V56 C98 44 108 38 120 38 C132 38 142 44 142 56 V72',
          ...strokeAttrs,
        }),
        createSvgElement('line', { x1: 96, y1: 94, x2: 144, y2: 94, ...strokeAttrs }),
      ];
    case 'pouch':
      return [
        createSvgElement('rect', {
          x: 64,
          y: 62,
          width: 112,
          height: 66,
          rx: 16,
          ...softFill,
          ...strokeAttrs,
        }),
        createSvgElement('line', { x1: 66, y1: 86, x2: 174, y2: 86, ...strokeAttrs }),
        createSvgElement('rect', { x: 148, y: 80, width: 14, height: 12, rx: 3, fill: accent }),
      ];
    default:
      return [
        createSvgElement('circle', { cx: 120, cy: 90, r: 34, ...softFill, ...strokeAttrs }),
      ];
  }
}

function createProductArtwork(product) {
  const [bgColor, accentColor] = product.palette;
  const svg = createSvgElement('svg', {
    viewBox: '0 0 240 180',
    preserveAspectRatio: 'xMidYMid slice',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  svg.appendChild(createSvgElement('rect', { width: 240, height: 180, fill: bgColor }));
  svg.appendChild(
    createSvgElement('circle', {
      cx: 120,
      cy: 90,
      r: 58,
      fill: '#FFFFFF',
      'fill-opacity': '0.32',
    })
  );

  for (const node of createIconNodes(product.icon, accentColor)) {
    svg.appendChild(node);
  }

  return svg;
}

function getFilteredProducts() {
  const query = state.search.trim().toLowerCase();

  const filtered = PRODUCTS.filter((product) => {
    if (state.category !== 'all' && product.category !== state.category) {
      return false;
    }
    if (!query) {
      return true;
    }
    const categoryLabel = CATEGORY_LABELS.get(product.category) ?? '';
    return (
      product.title.toLowerCase().includes(query) ||
      product.description.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query) ||
      categoryLabel.toLowerCase().includes(query)
    );
  });

  if (state.sort === 'price-asc') {
    return [...filtered].sort((a, b) => a.price - b.price);
  }
  if (state.sort === 'price-desc') {
    return [...filtered].sort((a, b) => b.price - a.price);
  }
  if (state.sort === 'rating-desc') {
    return [...filtered].sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
  }
  return filtered;
}

function getCartDetails() {
  const items = [];
  let itemCount = 0;
  let subtotal = 0;

  for (const entry of state.cart) {
    const product = PRODUCTS_BY_ID.get(entry.id);
    if (!product) continue;
    const lineTotal = product.price * entry.qty;
    items.push({ product, qty: entry.qty, lineTotal });
    itemCount += entry.qty;
    subtotal += lineTotal;
  }

  const shipping =
    subtotal === 0 ? 0 : subtotal > FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_RATE;
  const total = subtotal + shipping;

  return { items, itemCount, subtotal, shipping, total };
}

function createProductCard(product) {
  const article = document.createElement('article');
  article.className = 'product-card';
  article.dataset.productId = product.id;

  const media = document.createElement('div');
  media.className = 'product-media';
  media.appendChild(createProductArtwork(product));

  if (product.badge) {
    const badge = document.createElement('span');
    badge.className = 'product-badge';
    badge.textContent = product.badge;
    media.appendChild(badge);
  }

  const body = document.createElement('div');
  body.className = 'product-body';

  const meta = document.createElement('div');
  meta.className = 'product-meta';

  const category = document.createElement('span');
  category.className = 'product-category';
  category.textContent = CATEGORY_LABELS.get(product.category) ?? product.category;

  const rating = document.createElement('span');
  rating.className = 'product-rating';
  const star = document.createElement('span');
  star.setAttribute('aria-hidden', 'true');
  star.textContent = '★ ';
  const srPrefix = document.createElement('span');
  srPrefix.className = 'visually-hidden';
  srPrefix.textContent = 'Rated ';
  const srMid = document.createElement('span');
  srMid.className = 'visually-hidden';
  srMid.textContent = ' out of 5 from ';
  const srSuffix = document.createElement('span');
  srSuffix.className = 'visually-hidden';
  srSuffix.textContent = ' reviews';
  rating.append(
    star,
    srPrefix,
    product.rating.toFixed(1),
    srMid,
    `(${product.reviews})`,
    srSuffix
  );

  meta.append(category, rating);

  const title = document.createElement('h3');
  title.className = 'product-title';
  title.textContent = product.title;

  const desc = document.createElement('p');
  desc.className = 'product-desc';
  desc.textContent = product.description;

  const footer = document.createElement('div');
  footer.className = 'product-footer';

  const price = document.createElement('span');
  price.className = 'product-price';
  price.textContent = formatCurrency(product.price);

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'btn btn-primary btn-sm';
  addBtn.dataset.addToCart = product.id;
  addBtn.setAttribute('aria-label', `Add ${product.title} to bag`);
  addBtn.textContent = 'Add to bag';

  footer.append(price, addBtn);
  body.append(meta, title, desc, footer);
  article.append(media, body);

  return article;
}

function renderCategoryButtons() {
  if (!els.categoryFilters) return;
  const buttons = els.categoryFilters.querySelectorAll('[data-category]');
  for (const button of buttons) {
    const isActive = button.dataset.category === state.category;
    button.setAttribute('aria-pressed', String(isActive));
  }
}

function renderCatalog() {
  const filtered = getFilteredProducts();

  if (els.resultsStatus) {
    const noun = PRODUCTS.length === 1 ? 'product' : 'products';
    const nextText = `Showing ${filtered.length} of ${PRODUCTS.length} ${noun}`;
    window.clearTimeout(resultsStatusTimer);
    resultsStatusTimer = window.setTimeout(() => {
      if (els.resultsStatus) {
        els.resultsStatus.textContent = nextText;
      }
    }, 300);
  }

  if (els.emptyState) {
    els.emptyState.hidden = filtered.length > 0;
  }

  if (!els.productGrid) return;
  const fragment = document.createDocumentFragment();
  for (const product of filtered) {
    fragment.appendChild(createProductCard(product));
  }
  els.productGrid.replaceChildren(fragment);
}

function createCartRow(item, rowTag) {
  const { product, qty } = item;
  const row = document.createElement(rowTag);
  row.className = 'cart-item';
  row.dataset.productId = product.id;

  const media = document.createElement('div');
  media.className = 'cart-item-media';
  media.appendChild(createProductArtwork(product));

  const info = document.createElement('div');
  info.className = 'cart-item-info';

  const title = document.createElement('div');
  title.className = 'cart-item-title';
  title.textContent = product.title;

  const price = document.createElement('div');
  price.className = 'cart-item-price';
  price.textContent = formatCurrency(product.price * qty);

  const qtyControl = document.createElement('div');
  qtyControl.className = 'qty-control';
  qtyControl.setAttribute('role', 'group');
  qtyControl.setAttribute('aria-label', `Quantity for ${product.title}`);

  const decBtn = document.createElement('button');
  decBtn.type = 'button';
  decBtn.className = 'qty-btn';
  decBtn.dataset.action = 'dec';
  decBtn.dataset.id = product.id;
  decBtn.setAttribute('aria-label', `Decrease quantity of ${product.title}`);
  decBtn.textContent = '−';

  const qtyValue = document.createElement('span');
  qtyValue.className = 'qty-value';
  qtyValue.textContent = String(qty);

  const incBtn = document.createElement('button');
  incBtn.type = 'button';
  incBtn.className = 'qty-btn';
  incBtn.dataset.action = 'inc';
  incBtn.dataset.id = product.id;
  incBtn.setAttribute('aria-label', `Increase quantity of ${product.title}`);
  incBtn.disabled = qty >= MAX_ITEM_QTY;
  incBtn.textContent = '+';

  qtyControl.append(decBtn, qtyValue, incBtn);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'cart-remove-btn';
  removeBtn.dataset.action = 'remove';
  removeBtn.dataset.id = product.id;
  removeBtn.setAttribute('aria-label', `Remove ${product.title} from bag`);
  removeBtn.textContent = 'Remove';

  info.append(title, price, qtyControl, removeBtn);
  row.append(media, info);
  return row;
}

function renderCart() {
  const { items, itemCount, subtotal, shipping, total } = getCartDetails();

  if (els.cartCount) {
    els.cartCount.textContent = String(itemCount);
  }
  if (els.cartCountLabel) {
    els.cartCountLabel.textContent = itemCount === 1 ? ' item' : ' items';
  }
  if (els.cartEmpty) {
    els.cartEmpty.hidden = items.length > 0;
  }
  if (els.cartSummary) {
    els.cartSummary.hidden = items.length === 0;
  }
  if (els.cartClearBtn) {
    els.cartClearBtn.disabled = items.length === 0;
  }
  if (els.checkoutOpenBtn) {
    els.checkoutOpenBtn.disabled = items.length === 0;
  }

  if (els.cartSubtotal) {
    els.cartSubtotal.textContent = formatCurrency(subtotal);
  }
  if (els.cartShipping) {
    els.cartShipping.textContent =
      shipping === 0 && subtotal > 0 ? 'Free' : formatCurrency(shipping);
  }
  if (els.cartTotal) {
    els.cartTotal.textContent = formatCurrency(total);
  }
  if (els.checkoutTotal) {
    els.checkoutTotal.textContent = formatCurrency(total);
  }

  if (!els.cartItems) return;
  const rowTag =
    els.cartItems.tagName === 'UL' || els.cartItems.tagName === 'OL' ? 'li' : 'div';
  const fragment = document.createDocumentFragment();
  for (const item of items) {
    fragment.appendChild(createCartRow(item, rowTag));
  }
  els.cartItems.replaceChildren(fragment);
}

function removeToast(toast) {
  const timerId = toastTimers.get(toast);
  if (timerId !== undefined) {
    window.clearTimeout(timerId);
    toastTimers.delete(toast);
  }
  toast.remove();
}

function showToast(message) {
  if (!els.toastRegion) return;

  while (els.toastRegion.children.length >= MAX_VISIBLE_TOASTS) {
    const oldest = els.toastRegion.firstElementChild;
    if (!(oldest instanceof HTMLElement)) break;
    removeToast(oldest);
  }

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  els.toastRegion.appendChild(toast);

  const timerId = window.setTimeout(() => removeToast(toast), TOAST_DURATION_MS);
  toastTimers.set(toast, timerId);
}

function addToCart(productId) {
  const product = PRODUCTS_BY_ID.get(productId);
  if (!product) return;

  const existing = state.cart.find((entry) => entry.id === productId);
  if (existing) {
    if (existing.qty >= MAX_ITEM_QTY) {
      showToast(`Maximum quantity (${MAX_ITEM_QTY}) reached for ${product.title}.`);
      return;
    }
    existing.qty += 1;
  } else {
    state.cart.push({ id: productId, qty: 1 });
  }

  saveCart();
  renderCart();
  showToast(`Added ${product.title} to bag.`);
}

function updateCartQty(productId, delta) {
  const index = state.cart.findIndex((entry) => entry.id === productId);
  if (index === -1) return;

  const product = PRODUCTS_BY_ID.get(productId);
  if (delta > 0 && state.cart[index].qty >= MAX_ITEM_QTY) {
    if (product) {
      showToast(`Maximum quantity (${MAX_ITEM_QTY}) reached for ${product.title}.`);
    }
    return;
  }

  const nextQty = state.cart[index].qty + delta;
  if (nextQty <= 0) {
    removeFromCart(productId);
    return;
  }

  state.cart[index].qty = Math.min(MAX_ITEM_QTY, nextQty);
  saveCart();
  renderCart();
}

function removeFromCart(productId) {
  const product = PRODUCTS_BY_ID.get(productId);
  const next = state.cart.filter((entry) => entry.id !== productId);
  if (next.length === state.cart.length) return;

  state.cart = next;
  saveCart();
  renderCart();

  if (product) {
    showToast(`Removed ${product.title} from bag.`);
  }
}

function clearCart({ silent = false } = {}) {
  if (state.cart.length === 0) return;
  state.cart = [];
  saveCart();
  renderCart();
  if (!silent) {
    showToast('Bag cleared.');
  }
}

function openDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) {
      dialog.showModal();
    }
  } else {
    dialog.setAttribute('open', '');
  }
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') {
    if (dialog.open) {
      dialog.close();
    }
  } else {
    dialog.removeAttribute('open');
  }
}

function wireDialogDismissal(dialog) {
  if (!dialog) return;
  let startedOnBackdrop = false;
  dialog.addEventListener('pointerdown', (event) => {
    startedOnBackdrop = event.target === dialog;
  });
  dialog.addEventListener('click', (event) => {
    if (startedOnBackdrop && event.target === dialog) {
      closeDialog(dialog);
    }
    startedOnBackdrop = false;
  });
}

const CHECKOUT_FIELDS = [
  {
    key: 'name',
    inputId: 'checkout-name',
    errorId: 'error-name',
    validate: (value) => (value.length >= 2 ? '' : 'Please enter your full name.'),
  },
  {
    key: 'email',
    inputId: 'checkout-email',
    errorId: 'error-email',
    validate: (value) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
        ? ''
        : 'Please enter a valid email address.',
  },
  {
    key: 'address',
    inputId: 'checkout-address',
    errorId: 'error-address',
    validate: (value) => (value.length >= 5 ? '' : 'Please enter your street address.'),
  },
  {
    key: 'city',
    inputId: 'checkout-city',
    errorId: 'error-city',
    validate: (value) => (value.length >= 2 ? '' : 'Please enter your city.'),
  },
  {
    key: 'zip',
    inputId: 'checkout-zip',
    errorId: 'error-zip',
    validate: (value) =>
      /^[A-Za-z0-9][A-Za-z0-9\s-]{2,9}$/.test(value)
        ? ''
        : 'Please enter a valid ZIP or postal code.',
  },
];

function setFieldError(input, errorEl, message) {
  if (!input || !errorEl) return;
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', errorEl.id);
    errorEl.textContent = message;
    errorEl.hidden = false;
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    errorEl.textContent = '';
    errorEl.hidden = true;
  }
}

function clearAllCheckoutErrors() {
  for (const field of CHECKOUT_FIELDS) {
    const input = document.getElementById(field.inputId);
    const errorEl = document.getElementById(field.errorId);
    setFieldError(input, errorEl, '');
  }
}

function resetCheckoutView() {
  if (els.checkoutForm) {
    els.checkoutForm.hidden = false;
  }
  if (els.orderConfirmation) {
    els.orderConfirmation.hidden = true;
  }
  clearAllCheckoutErrors();
}

function generateOrderId() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      code += alphabet[byte % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `AG-${code}`;
}

function handleCheckoutSubmit(event) {
  event.preventDefault();

  if (state.cart.length === 0) {
    showToast('Your bag is empty.');
    closeDialog(els.checkoutDialog);
    return;
  }

  let firstInvalid = null;
  const values = {};

  for (const field of CHECKOUT_FIELDS) {
    const input = document.getElementById(field.inputId);
    const errorEl = document.getElementById(field.errorId);
    const value = input && 'value' in input ? String(input.value).trim() : '';
    values[field.key] = value;

    const errorMessage = field.validate(value);
    setFieldError(input, errorEl, errorMessage);
    if (errorMessage && !firstInvalid && input) {
      firstInvalid = input;
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  const { itemCount, total } = getCartDetails();
  const orderId = generateOrderId();
  const itemNoun = itemCount === 1 ? 'item' : 'items';

  if (els.orderId) {
    els.orderId.textContent = orderId;
  }
  if (els.orderSummaryText) {
    els.orderSummaryText.textContent = `${itemCount} ${itemNoun} totaling ${formatCurrency(total)} will ship to ${values.city}, ${values.zip}.`;
  }

  if (els.checkoutForm) {
    els.checkoutForm.hidden = true;
    els.checkoutForm.reset();
  }
  if (els.orderConfirmation) {
    els.orderConfirmation.hidden = false;
  }

  clearAllCheckoutErrors();
  clearCart({ silent: true });
  showToast(`Order ${orderId} confirmed.`);

  const confirmationHeading = document.getElementById('order-confirmation-title');
  if (confirmationHeading) {
    confirmationHeading.focus();
  }
}

function resetFilters() {
  state.search = '';
  state.category = 'all';
  state.sort = 'featured';

  if (els.searchInput) {
    els.searchInput.value = '';
  }
  if (els.sortSelect) {
    els.sortSelect.value = 'featured';
  }

  renderCategoryButtons();
  renderCatalog();

  if (els.searchInput) {
    els.searchInput.focus();
  }
}

function bindEvents() {
  if (els.themeToggle) {
    els.themeToggle.addEventListener('click', () => {
      const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }

  if (typeof window.matchMedia === 'function') {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = (event) => {
      const saved = readStorage(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return;
      applyTheme(event.matches ? 'dark' : 'light', { persist: false });
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
    }
  }

  if (els.searchInput) {
    els.searchInput.addEventListener('input', (event) => {
      state.search = String(event.target.value ?? '');
      renderCatalog();
    });
  }

  if (els.categoryFilters) {
    els.categoryFilters.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target.closest('[data-category]') : null;
      if (!target) return;
      const category = target.getAttribute('data-category');
      if (!category || !VALID_CATEGORIES.has(category)) return;
      state.category = category;
      renderCategoryButtons();
      renderCatalog();
    });
  }

  if (els.sortSelect) {
    els.sortSelect.addEventListener('change', (event) => {
      const nextSort = String(event.target.value ?? 'featured');
      state.sort = VALID_SORTS.has(nextSort) ? nextSort : 'featured';
      renderCatalog();
    });
  }

  if (els.resetFiltersBtn) {
    els.resetFiltersBtn.addEventListener('click', resetFilters);
  }

  if (els.productGrid) {
    els.productGrid.addEventListener('click', (event) => {
      const button =
        event.target instanceof Element ? event.target.closest('[data-add-to-cart]') : null;
      if (!button) return;
      const productId = button.getAttribute('data-add-to-cart');
      if (!productId) return;
      addToCart(productId);
    });
  }

  if (els.cartOpenBtn) {
    els.cartOpenBtn.addEventListener('click', () => {
      renderCart();
      openDialog(els.cartDialog);
    });
  }

  if (els.cartCloseBtn) {
    els.cartCloseBtn.addEventListener('click', () => closeDialog(els.cartDialog));
  }

  if (els.cartItems) {
    els.cartItems.addEventListener('click', (event) => {
      const button =
        event.target instanceof Element
          ? event.target.closest('[data-action][data-id]')
          : null;
      if (!button) return;
      const action = button.getAttribute('data-action');
      const id = button.getAttribute('data-id');
      if (!id) return;

      const row = button.closest('.cart-item');
      const fallbackRemoveId =
        row?.nextElementSibling?.getAttribute('data-product-id') ??
        row?.previousElementSibling?.getAttribute('data-product-id') ??
        null;

      if (action === 'inc') {
        updateCartQty(id, 1);
      } else if (action === 'dec') {
        updateCartQty(id, -1);
      } else if (action === 'remove') {
        removeFromCart(id);
      }

      const escapedId = CSS.escape(id);
      const stillThere = els.cartItems.querySelector(
        `[data-action="${action}"][data-id="${escapedId}"]`
      );
      if (stillThere instanceof HTMLElement && !stillThere.disabled) {
        stillThere.focus();
      } else if (stillThere instanceof HTMLElement && stillThere.disabled) {
        const decFallback = els.cartItems.querySelector(
          `[data-action="dec"][data-id="${escapedId}"]`
        );
        if (decFallback instanceof HTMLElement) decFallback.focus();
      } else if (fallbackRemoveId) {
        const fallbackBtn = els.cartItems.querySelector(
          `[data-action="remove"][data-id="${CSS.escape(fallbackRemoveId)}"]`
        );
        if (fallbackBtn instanceof HTMLElement) fallbackBtn.focus();
      } else if (els.cartCloseBtn) {
        els.cartCloseBtn.focus();
      }
    });
  }

  if (els.cartClearBtn) {
    els.cartClearBtn.addEventListener('click', () => clearCart());
  }

  if (els.checkoutOpenBtn) {
    els.checkoutOpenBtn.addEventListener('click', () => {
      if (state.cart.length === 0) {
        showToast('Your bag is empty.');
        return;
      }
      closeDialog(els.cartDialog);
      resetCheckoutView();
      renderCart();
      openDialog(els.checkoutDialog);
      const nameInput = document.getElementById('checkout-name');
      if (nameInput) nameInput.focus();
    });
  }

  if (els.checkoutCloseBtn) {
    els.checkoutCloseBtn.addEventListener('click', () => closeDialog(els.checkoutDialog));
  }

  if (els.checkoutDialog) {
    els.checkoutDialog.addEventListener('close', () => {
      resetCheckoutView();
      if (els.cartOpenBtn) {
        els.cartOpenBtn.focus();
      }
    });
  }

  if (els.checkoutForm) {
    els.checkoutForm.addEventListener('submit', handleCheckoutSubmit);
    for (const field of CHECKOUT_FIELDS) {
      const input = document.getElementById(field.inputId);
      const errorEl = document.getElementById(field.errorId);
      if (!input || !errorEl) continue;
      input.addEventListener('input', () => setFieldError(input, errorEl, ''));
    }
  }

  if (els.orderDoneBtn) {
    els.orderDoneBtn.addEventListener('click', () => {
      if (els.checkoutForm) {
        els.checkoutForm.reset();
      }
      resetCheckoutView();
      closeDialog(els.checkoutDialog);
    });
  }

  wireDialogDismissal(els.cartDialog);
  wireDialogDismissal(els.checkoutDialog);
}

function cacheElements() {
  els = {
    themeToggle: document.getElementById('theme-toggle'),
    cartOpenBtn: document.getElementById('cart-open-btn'),
    cartCount: document.getElementById('cart-count'),
    cartCountLabel: document.getElementById('cart-count-label'),
    searchInput: document.getElementById('search-input'),
    categoryFilters: document.getElementById('category-filters'),
    sortSelect: document.getElementById('sort-select'),
    resultsStatus: document.getElementById('results-status'),
    productGrid: document.getElementById('product-grid'),
    emptyState: document.getElementById('empty-state'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    cartDialog: document.getElementById('cart-dialog'),
    cartCloseBtn: document.getElementById('cart-close-btn'),
    cartEmpty: document.getElementById('cart-empty'),
    cartItems: document.getElementById('cart-items'),
    cartSummary: document.getElementById('cart-summary'),
    cartSubtotal: document.getElementById('cart-subtotal'),
    cartShipping: document.getElementById('cart-shipping'),
    cartTotal: document.getElementById('cart-total'),
    cartClearBtn: document.getElementById('cart-clear-btn'),
    checkoutOpenBtn: document.getElementById('checkout-open-btn'),
    checkoutDialog: document.getElementById('checkout-dialog'),
    checkoutCloseBtn: document.getElementById('checkout-close-btn'),
    checkoutForm: document.getElementById('checkout-form'),
    checkoutTotal: document.getElementById('checkout-total'),
    orderConfirmation: document.getElementById('order-confirmation'),
    orderId: document.getElementById('order-id'),
    orderSummaryText: document.getElementById('order-summary-text'),
    orderDoneBtn: document.getElementById('order-done-btn'),
    toastRegion: document.getElementById('toast-region'),
  };
}

function init() {
  cacheElements();
  applyTheme(loadThemePreference(), { persist: false });
  state.cart = loadCart();
  renderCategoryButtons();
  renderCatalog();
  renderCart();
  bindEvents();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
