// Run with: playwright-cli run-code --filename=tests/lot-images-browser.js
// Browser fixtures only; Supplier upload ownership and catalog visibility are tested against SQL separately.
async page => {
  const checks = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let role = 'DISTRIBUTOR';
  const lots = [
    { batchId: 1, batchCode: 'IMAGE-OWNED', productName: 'Khoai tây Đà Lạt', cropName: 'Khoai tây', supplierName: 'Nhà cung cấp', origin: 'Đà Lạt', qualityGrade: 'A', harvestDate: '2026-12-05', expiryDate: '2027-01-05', weightKg: 60, wholeLotPrice: 500000, imageUrl: '/api/supplier-files/batches/1/image?version=owned' },
    { batchId: 2, batchCode: 'IMAGE-NONE', productName: 'Gạo ST25', cropName: 'Gạo', supplierName: 'Nhà cung cấp', origin: 'Sóc Trăng', qualityGrade: 'A', harvestDate: '2026-12-05', expiryDate: '2027-01-05', weightKg: 100, wholeLotPrice: 800000, imageUrl: null },
    { batchId: 3, batchCode: 'IMAGE-MISSING', productName: 'Cà rốt', cropName: 'Cà rốt', supplierName: 'Nhà cung cấp', origin: 'Đà Lạt', qualityGrade: 'B', harvestDate: '2026-12-05', expiryDate: '2027-01-05', weightKg: 70, wholeLotPrice: 600000, imageUrl: '/api/supplier-files/batches/3/image?version=missing' }
  ];
  const require = (condition, message) => { if (!condition) throw new Error(message); };
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (path.includes('/supplier-files/batches/1/image')) {
      await route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII=', 'base64') }); return;
    }
    if (path.includes('/supplier-files/batches/3/image')) { await route.fulfill({ status: 404, body: '' }); return; }
    let data = { items: [], totalCount: 0, page: 1, pageSize: 10 };
    if (path === '/api/user-profiles/me') data = { isProfileComplete: true, roleCode: role };
    else if (path === '/api/distributor/orders/catalog') data = { items: lots, totalCount: lots.length, page: 1, pageSize: 10 };
    else if (path === '/api/distributor/orders/catalog/1') data = { ...lots[0], categoryName: 'Rau củ', province: 'Lâm Đồng', district: '', ward: '', batchStatus: 'IN_STOCK', canPurchase: true, packagingType: null, packageCount: null, packageUnitWeightKg: null, minTempC: null, maxTempC: null, minHumidityPct: null, maxHumidityPct: null, qcResult: 'PASS', qcCompletedAt: null, inspectionStandardName: null, inspectionStandardVersionNo: null };
    else if (path.endsWith('/qr-code')) data = { status: 'PENDING', batchCode: lots[0].batchCode, qrImageUrl: null, traceabilityUrl: null };
    else if (path === '/api/notifications') data = { items: [], unreadCount: 0 };
    else if (path.endsWith('/initialize')) data = { baselineIds: [] };
    else if (path.endsWith('/poll')) data = [];
    await route.fulfill({ status: 200, json: { isSuccess: true, data } });
  });
  const session = role => ({ user: { id: 1, name: 'Kiểm thử ảnh lô', email: 'ui@test.invalid', role }, accessToken: 'ui-fixture-token', refreshToken: 'unused', expiresAt: new Date(Date.now()+3600000).toISOString(), refreshTokenExpiresAt: new Date(Date.now()+7200000).toISOString() });
  await page.goto('http://localhost:5173/login');
  await page.evaluate(value => localStorage.setItem('saw.auth-session', JSON.stringify(value)), session(role));
  await page.goto('http://localhost:5173/distributor/catalog');
  await page.locator('.dist-market-card').nth(2).waitFor();
  const cards = page.locator('.dist-market-card');
  await page.waitForFunction(() => [...document.querySelectorAll('.dist-market-card img')].every(img => img.complete && img.naturalWidth > 0));
  require((await cards.nth(0).locator('img').getAttribute('src')).includes('/supplier-files/batches/1/image'), 'Uploaded image should be shown');
  require(await cards.nth(0).getByText('Ảnh minh họa', { exact: true }).count() === 0, 'Uploaded image must not be labeled as an illustration');
  for (const index of [1,2]) {
    require((await cards.nth(index).locator('img').getAttribute('src')).includes('home-produce'), 'Absent or broken image should use default');
    require(await cards.nth(index).getByText('Ảnh minh họa', { exact: true }).isVisible(), 'Default image should be labeled');
  }

  const checkBadges = async () => {
    const metrics = await page.locator('.dist-market-image').evaluateAll(elements => elements.map(element => {
      const image = element.getBoundingClientRect(), badge = element.querySelector('.dist-grade-badge').getBoundingClientRect();
      return { imageWidth: image.width, imageHeight: image.height, width: badge.width, height: badge.height, left: badge.left - image.left, top: badge.top - image.top };
    }));
    require(metrics.length === 3, 'Uploaded, default and failed-image cards are all present');
    for (const value of metrics) {
      require(value.height < 40 && value.width < value.imageWidth * .8, 'Grade badge must stay compact instead of covering the photo');
      require(value.width * value.height < value.imageWidth * value.imageHeight * .2, 'Grade badge must cover less than 20% of the image');
      require(value.left >= 0 && value.left <= 12 && value.top >= 0 && value.top <= 12, 'Grade remains at the upper-left corner');
    }
  };
  await checkBadges();
  await cards.nth(0).locator('.dist-market-image').scrollIntoViewIfNeeded();
  const centerTag = await cards.nth(0).locator('.dist-market-image').evaluate(element => {
    const r = element.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.tagName;
  });
  require(centerTag === 'IMG', 'The center of the Supplier photo must not be covered by an overlay');
  checks.push('Desktop Supplier photo remains uncovered and all grade badges stay compact');
  await page.setViewportSize({ width: 390, height: 844 });
  await cards.nth(0).locator('.dist-market-image').scrollIntoViewIfNeeded();
  await checkBadges();
  await page.screenshot({ path: 'test-results/lot-images/mobile.png', fullPage: true });
  checks.push('Mobile uploaded/default/error image cards keep compact upper-left grade badges');
  await page.setViewportSize({ width: 1440, height: 950 });
  checks.push('Catalog uses Supplier image, defaults for missing images and falls back on HTTP 404');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/lot-images/catalog.png', fullPage: true });
  await cards.nth(0).getByRole('button', { name: 'Chọn mua lô', exact: true }).click();
  await page.locator('a[href="/distributor/cart"]').first().click();
  await page.locator('.dist-cart-item-image img').waitFor();
  require((await page.locator('.dist-cart-item-image img').getAttribute('src')).includes('/supplier-files/batches/1/image'), 'Cart keeps selected lot image');
  checks.push('Cart retains selected lot image');
  await page.getByRole('link', { name: 'Chi tiết', exact: true }).click();
  await page.locator('.dist-lot-product-photo img').waitFor();
  require((await page.locator('.dist-lot-product-photo img').getAttribute('src')).includes('/supplier-files/batches/1/image'), 'Lot detail uses same uploaded image');
  checks.push('Lot detail uses same uploaded image');
  role = 'WAREHOUSE_MANAGER';
  await page.evaluate(value => localStorage.setItem('saw.auth-session', JSON.stringify(value)), session(role));
  await page.goto('http://localhost:5173/warehouse-manager/contracts');
  await page.getByRole('link', { name: 'Sức chứa kho', exact: true }).waitFor();
  require(await page.getByRole('link', { name: 'Tồn kho', exact: true }).count() === 0, 'Warehouse sidebar should hide inventory tab');
  require(await page.getByRole('link', { name: 'Quản lý lô hàng', exact: true }).isVisible(), 'Other warehouse navigation remains available');
  await page.screenshot({ path: 'test-results/lot-images/sidebar.png', fullPage: true });
  checks.push('Warehouse sidebar hides inventory and preserves other links');
  require(errors.length === 0, errors.join('; '));
  return { mode: 'Playwright CLI, real FE, mocked API/image fixtures', passed: checks.length, checks, errors };
}
