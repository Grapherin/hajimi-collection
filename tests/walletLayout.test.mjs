import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangePins, coverTicket, dragPin, gridLayout, gridTarget, pinFrame, pinInset, pinLayout, pinPose, pocketDepth, portraitPose, stackedLayout, quarterTurn, walletLayout } from '../src/walletLayout.js';

const phones = [
  // width, height, sample top + bottom safe insets
  [320, 568, 20], [375, 667, 20], [375, 812, 78], [390, 844, 81],
  [393, 852, 93], [414, 896, 82], [430, 932, 93], [440, 956, 96],
];

test('one to ten enamel pins sit between the cover lettering and the photo garden', () => {
  for (const [width,height] of phones) for (const fontScale of [1,1.4]) {
    const wallet = walletLayout({width,height,fontScale});
    const art = wallet.shellHeight - 159;
    for (let n=0;n<=10;n++) {
      const pins=pinLayout(wallet,n);
      assert.equal(pins.length,n);
      for (const [i,p] of pins.entries()) {
        assert.ok(p.size >= 35);
        assert.ok(p.right > 12 && p.right+p.size < wallet.shellWidth-12);
        assert.ok(p.top >= art*0.115 + wallet.bookWidth*0.33);
        assert.ok(p.top+p.size < art*0.572);
        for (const q of pins.slice(i+1)) assert.ok(Math.hypot(p.right-q.right,p.top-q.top)>=p.size+5);
      }
    }
  }
});

test('pin centre and angle follow free movement, with circular handles and safe edges across sizes', () => {
  for (const [width, height] of phones) {
    const l = walletLayout({ width, height, fontScale: 1.4 });
    const origin = { x: 140, y: 160, size: 50, angle: 155 };
    const moved = pinFrame(l, dragPin(l, origin, { dx: 24, dy: -42 }));
    assert.ok(Math.abs(moved.x - 164) < 1e-6 && Math.abs(moved.y - 118) < 1e-6);
    const turned = pinFrame(l, dragPin(l, moved, { dx: -50, dy: 75 }, { x: 50, y: 0 }));
    assert.ok(Math.abs(turned.size - 75) < 1e-6);
    assert.equal(turned.angle, -115);
    assert.equal(turned.x, moved.x);
    assert.equal(turned.y, moved.y);
    for (const dx of [-900, 900]) for (const dy of [-900, 900]) {
      const p = pinFrame(l, dragPin(l, { ...origin, size: 900 }, { dx, dy }));
      assert.ok(p.x - p.size / 2 >= 6 && p.x + p.size / 2 <= l.shellWidth - 6);
      assert.ok(p.y - p.size / 2 >= 6 && p.y + p.size / 2 <= l.shellHeight - 159 - 6);
    }
    assert.deepEqual(dragPin(l, moved, { dx: NaN, dy: -1 }), pinPose(l, moved));
  }
});

test('pose is proportional on a second phone and adding a pin leaves the saved pin alone', () => {
  const small = walletLayout({ width: 320, height: 568 });
  const large = walletLayout({ width: 430, height: 932 });
  const saved = arrangePins(small, ['letter', 'window']).window;
  const next = arrangePins(large, ['moon', 'letter'], { moon: saved, cats4: saved });
  assert.deepEqual(next.moon, saved);
  assert.ok(!next.cats4);
  const a = pinFrame(large, saved), b = pinFrame(large, next.letter);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > (a.size + b.size) / 2);
  assert.ok(Math.abs(a.x / large.shellWidth - saved.x) < 1e-6);
  assert.ok(Math.abs(a.size / large.shellWidth - saved.size) < 1e-6);
});

test('portrait cover and continuous stacked pockets fit the same footprint across phone sizes', () => {
  for (const [width, height, safeArea] of phones) {
    const book = walletLayout({ width, height });
    const pocket = stackedLayout(book);
    assert.ok(book.bookHeight / book.bookWidth >= (height >= 2 * width ? 1.65 : 1.5));
    assert.ok(book.bookWidth >= width * 0.74 && book.bookWidth <= width * 0.84);
    assert.ok(book.bookWidth * 1.02 < book.controlsWidth);
    assert.ok(book.controlsWidth <= width - 28);
    assert.ok(book.shellWidth >= width * 0.89 && book.shellWidth < width - 20);
    assert.ok(book.shellHeight >= 60 + book.bookHeight + 110);
    assert.ok(book.shellHeight + book.top + book.bottom + 6 + safeArea <= height);
    assert.equal(pocket.width + 13 + 3, book.shellWidth);
    assert.ok(pocket.width >= book.bookWidth);
    assert.ok(Math.abs(book.slots * pocket.height + pocket.end * 2 - book.bookHeight) < 1e-6);
    assert.ok(pocket.height >= 44);
    assert.ok(book.slots >= 4 && book.slots <= 9);
    assert.ok(pocket.height >= 76 && pocket.exposed - 9 >= 42);
    // Standard header, 44 pt pager, margin, 52 pt paired actions.
    const used = book.top + 63 + book.bookHeight + book.below + 44 + 6 + 52 + book.bottom;
    assert.ok(used + safeArea <= height, String(width));
    assert.ok(used > height * 0.8);
  }
});

test('both cover actions clear the stitched tab and the fold, even with a low custom pin', () => {
  for (const [width, height] of phones) for (const fontScale of [1, 1.4]) {
    const layout = walletLayout({ width, height, fontScale });
    for (const depth of [109, pocketDepth(layout)]) {
      const ticket = coverTicket(layout.shellWidth, depth);
      const print = layout.shellWidth - 6 - 2 * ticket.inset - 4;
      assert.ok(print * 0.42 >= 100 && print * 0.58 >= 142);
      assert.ok(ticket.height - 4 >= 44 && ticket.bottom >= 14);
      assert.ok(depth - ticket.bottom - ticket.height >= 38);
    }
  }
});

test('large cover defaults keep the count clear and all portraits above the tilted lip', () => {
  for (const [width, height] of phones) for (const fontScale of [1, 1.4]) {
    const layout = walletLayout({ width, height, fontScale });
    const h = layout.shellHeight;
    const lip = h - pocketDepth(layout);
    const portraits = [0,1,2].map(i => pinFrame(layout, portraitPose(layout, i, 3)));
    assert.ok(portraits[0].x < portraits[1].x && portraits[1].x < portraits[2].x);
    assert.ok(portraits[1].y < portraits[0].y);
    for (const p of portraits) {
      assert.ok(pinInset + p.y < lip - 24);
      assert.ok(pinInset + p.y + p.size * 0.81 > lip);
    }
    const saved = { x: .17, y: .29, size: .21, angle: -30 };
    for (const keys of [['moon'],['moon','window'],['moon','window','cats4']]) {
      assert.deepEqual(arrangePins(layout,keys,{moon:saved}).moon, saved);
      for (const pose of Object.values(arrangePins(layout,keys))) {
        const pin = pinFrame(layout,pose);
        assert.ok(pinInset + pin.y - pin.size / 2 > (h < 660 ? 92 : 101));
        assert.ok(pinInset + pin.y + pin.size / 2 < lip);
      }
    }
  }
});

test('grid destinations include scroll, reject gaps beyond last card and out-of-bounds drops', () => {
  for (const [width,height] of phones) {
    const g=gridLayout(walletLayout({width,height,fontScale:1.4}));
    const bottom=5*(g.height+g.gap);
    assert.equal(gridTarget(g,13,30,40,bottom),10);
    assert.equal(gridTarget(g,13,g.width+25,40,bottom),11);
    assert.equal(gridTarget(g,13,g.width+25,g.height+28,bottom),null);
    assert.equal(gridTarget(g,13,-1,40,bottom),null);
    assert.equal(gridTarget(g,13,32,g.viewport+1,bottom),null);
  }
});

test('portrait fits without compression and leaves pocket edges accessible at all sizes', () => {
  const capacities = new Set();
  for (const [width, height] of phones) for (const fontScale of [1, 1.25, 1.4]) {
    const p = stackedLayout(walletLayout({ width, height, fontScale }));
    capacities.add(p.slots);
    assert.ok(p.cardWidth + 36 <= p.width);
    assert.ok(p.cardHeight < p.total);
    assert.ok(Math.abs(p.cardWidth / p.cardHeight - 0.665) < 1e-6);
    assert.ok(p.exposed / p.cardHeight < 0.31);
    assert.ok(p.height > 50);
  }
  assert.ok(capacities.size >= 3);
});

test('whole cards fit a separate grid without stretching at all phone widths', () => {
  for (const [width, height] of phones) for (const fontScale of [1, 1.4]) {
    const layout = walletLayout({ width, height, fontScale });
    const g = gridLayout(layout);
    const rows = Math.floor(g.viewport / (g.height + g.gap));
    const span = g.width * g.columns + (g.columns - 1) * g.gap;
    assert.ok(span <= layout.bookWidth);
    const side = (layout.shellWidth - span) / 2;
    assert.ok(side + g.shift >= 20 && side - g.shift >= 10, 'spine and fore-edge clearances');
    const oldWidth = Math.floor(Math.min((layout.bookWidth - 22 - (layout.bookWidth < 260 ? 8 : 11)) / 2,
      ((layout.bookHeight - 12) / 2 - (layout.bookWidth < 260 ? 8 : 11)) * 0.665));
    assert.ok(g.width > oldWidth && g.gap < (layout.bookWidth < 260 ? 8 : 11));
    assert.ok(g.height * rows + (rows - 1) * g.gap <= layout.bookHeight);
    assert.ok(g.width >= 100 && rows >= 2);
    assert.ok(Math.abs(g.width / g.height - 0.665) < 1e-6);
  }
});

test('additional text and Android system bars reduce the object before the controls', () => {
  const phone = { width: 393, height: 852 };
  const regular = walletLayout(phone);
  const scaled = walletLayout({ ...phone, fontScale: 1.5 });
  assert.ok(scaled.bookHeight < regular.bookHeight);
  assert.equal(scaled.controlsWidth, regular.controlsWidth);
  const android = walletLayout({ width: 360, height: 740 }, 32);
  assert.ok(android.top >= 32 && android.bottom >= 48);
  const short = walletLayout({ width: 320, height: 430 }, 32);
  assert.ok(stackedLayout(short).height >= 44);
  assert.ok(short.bookHeight + short.top + short.bottom + 52 > 430);
});

test('rotated hide and perforated slip stay centred in their original bounds', () => {
  for (const [width, height, angle] of [[315, 529, '90deg'], [257, 115, '-90deg']]) {
    const image = quarterTurn(width, height, angle);
    assert.equal(image.width, height);
    assert.equal(image.height, width);
    assert.equal(image.left + image.width / 2, width / 2);
    assert.equal(image.top + image.height / 2, height / 2);
    assert.equal(image.transform[0].rotate, angle);
  }
});
