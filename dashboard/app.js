/* Token Radar — the page. Reads window.RADAR (written from the snapshot by main.ts) and renders:
   the board, a detail view for every protocol, the protocols whose token already trades, and the method. */

(function () {
  'use strict';

  var RADAR = window.RADAR;
  var app = document.getElementById('app');
  if (!RADAR) {
    app.innerHTML = '<p class="empty">No data: the page reads data.js, written beside dashboard/ by main.ts.</p>';
    return;
  }

  var state = { q: '', category: '', chain: '', sort: 'value', watch: false };

  /* Filters live in the hash too, so a filtered board has an address that can be
     shared or reloaded: #/?cat=Dexs&chain=Base&watch=1&sort=growth&q=vault */
  function readFilters() {
    var query = location.hash.indexOf('?') >= 0 ? location.hash.slice(location.hash.indexOf('?') + 1) : '';
    var params = new URLSearchParams(query);
    var sorts = ['value', 'tvl', 'growth', 'age', 'name'];
    if (params.get('q')) state.q = params.get('q');
    if (params.get('cat')) state.category = params.get('cat');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('sort') && sorts.indexOf(params.get('sort')) >= 0) state.sort = params.get('sort');
    if (params.get('watch') === '1') state.watch = true;
  }
  var bySlug = new Map();
  RADAR.entries.forEach(function (e) { bySlug.set(e.slug, e); });
  var cats = new Map();
  RADAR.categories.forEach(function (c) { cats.set(c.category, c); });

  /* ------------------------------------------------------------ formatting */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function usd(n, places) {
    if (n == null || !isFinite(n)) return '—';
    var sign = n < 0 ? '-' : '';
    var v = Math.abs(n);
    var p = places == null ? 1 : places;
    if (v >= 1e12) return sign + '$' + (v / 1e12).toFixed(2) + 'T';
    if (v >= 1e9) return sign + '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return sign + '$' + (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return sign + '$' + (v / 1e3).toFixed(0) + 'K';
    return sign + '$' + v.toFixed(p);
  }

  function pct(v) {
    if (v == null || !isFinite(v)) return '<span class="flat">—</span>';
    var cls = v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }

  function age(days) {
    if (days == null) return 'unrecorded';
    if (days >= 730) return (days / 365.25).toFixed(1) + ' yr';
    if (days >= 60) return Math.round(days) + ' d';
    return days + ' d';
  }

  function mult(v) { return v.toFixed(3); }

  /* ------------------------------------------------------------ filters */

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var rows = RADAR.entries.filter(function (e) {
      if (state.watch && !e.watchlist) return false;
      if (state.category && e.category !== state.category) return false;
      if (state.chain && e.chains.indexOf(state.chain) === -1) return false;
      if (q && (e.name + ' ' + e.slug + ' ' + e.category).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var sort = state.sort;
    rows.sort(function (a, b) {
      if (sort === 'tvl') return b.tvl_usd - a.tvl_usd || a.rank - b.rank;
      if (sort === 'growth') return (b.change_7d == null ? -1e9 : b.change_7d) - (a.change_7d == null ? -1e9 : a.change_7d) || a.rank - b.rank;
      if (sort === 'age') return (b.days_without_token == null ? -1 : b.days_without_token) - (a.days_without_token == null ? -1 : a.days_without_token);
      if (sort === 'name') return a.name.localeCompare(b.name);
      return a.rank - b.rank;
    });
    return rows;
  }

  function chainOptions() {
    var counts = new Map();
    RADAR.entries.forEach(function (e) {
      e.chains.forEach(function (c) { counts.set(c, (counts.get(c) || 0) + 1); });
    });
    return Array.from(counts.entries()).filter(function (x) { return x[1] >= 8; })
      .sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); })
      .slice(0, 14);
  }

  /* ------------------------------------------------------------ board */

  function heroHtml() {
    var top = RADAR.entries[0];
    return '' +
      '<section class="hero">' +
        '<div>' +
          '<p class="eyebrow">DefiLlama snapshot · ' + esc(RADAR.as_of) + '</p>' +
          '<h1>Protocols with no token, ranked by what a launch would be worth.</h1>' +
          '<p class="lede">Token Radar reads <b>' + RADAR.protocols + '</b> protocols, finds the <b>' + RADAR.no_token + '</b> that record no token, and drops the ' + RADAR.excluded.length + ' that are a wrapped, staked or bridged product of one that already trades, a venue, or a numbered version. The remaining <b>' + RADAR.pre_token + '</b> are ranked the way their <b>token-bearing peers already trade</b>: the category\'s median market-cap-to-TVL multiple, applied to their TVL, then tilted by seven-day growth and by how long they have held that TVL without a launch. Every row carries a farm plan with costs and times.</p>' +
        '</div>' +
        '<dl class="hero-side">' +
          '<div><dt>Top implied value</dt><dd>' + usd(top.implied_value_usd) + '<small>' + esc(top.name) + '</small></dd></div>' +
          '<div><dt>Watchlist floor</dt><dd>' + RADAR.watchlist_size + '<small>at or above ' + usd(RADAR.floor_usd, 0) + '</small></dd></div>' +
          '<div><dt>Snapshot-wide multiple</dt><dd>' + mult(RADAR.global_multiple) + '×<small>median mcap / TVL</small></dd></div>' +
        '</dl>' +
      '</section>' +
      '<dl class="stats">' +
        '<div class="stat"><dt>Protocols read</dt><dd>' + RADAR.protocols + '</dd></div>' +
        '<div class="stat"><dt>Record no token</dt><dd>' + RADAR.no_token + '</dd></div>' +
        '<div class="stat"><dt>Ranked candidates</dt><dd>' + RADAR.pre_token + ' <span>of ' + RADAR.no_token + '</span></dd></div>' +
        '<div class="stat"><dt>Products set aside</dt><dd>' + RADAR.excluded.length + ' <span>wrapped, staked, venues</span></dd></div>' +
      '</dl>';
  }

  function controlsHtml() {
    var catOpts = RADAR.categories.filter(function (c) { return c.protocols >= 3; }).map(function (c) {
      return '<option value="' + esc(c.category) + '"' + (state.category === c.category ? ' selected' : '') + '>' + esc(c.category) + ' (' + c.protocols + ')</option>';
    }).join('');
    var chainOpts = chainOptions().map(function (x) {
      return '<option value="' + esc(x[0]) + '"' + (state.chain === x[0] ? ' selected' : '') + '>' + esc(x[0]) + ' (' + x[1] + ')</option>';
    }).join('');
    var sorts = [['value', 'Implied value'], ['tvl', 'TVL'], ['growth', '7-day growth'], ['age', 'Longest without a token'], ['name', 'Name']]
      .map(function (s) { return '<option value="' + s[0] + '"' + (state.sort === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('');
    return '' +
      '<div class="controls" role="search">' +
        '<label class="field search"><span class="sr-only"></span><input type="search" id="q" placeholder="Search a protocol, slug or category" value="' + esc(state.q) + '" aria-label="Search protocols"></label>' +
        '<label class="field"><select id="cat" aria-label="Category"><option value="">All categories</option>' + catOpts + '</select></label>' +
        '<label class="field"><select id="chain" aria-label="Chain"><option value="">All chains</option>' + chainOpts + '</select></label>' +
        '<label class="field"><select id="sort" aria-label="Sort by">' + sorts + '</select></label>' +
        '<label class="toggle"><input type="checkbox" id="watch"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>' +
        '<button class="reset" id="reset" type="button">Reset</button>' +
      '</div>';
  }

  function chipsHtml(rows) {
    var chips = [];
    if (state.category) chips.push('category: ' + state.category);
    if (state.chain) chips.push('chain: ' + state.chain);
    if (state.watch) chips.push('watchlist only');
    if (state.q) chips.push('“' + state.q + '”');
    return chips.length ? '<div class="chips">' + chips.map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + '</div>' : '';
  }

  function boardHtml() {
    var rows = filtered();
    var top = RADAR.entries[0].implied_value_usd;
    var body = rows.map(function (e) {
      var share = Math.max(1.5, Math.sqrt(e.implied_value_usd / top) * 100);
      var sub = esc(e.slug) + (e.chains.length ? '<span class="dot">·</span>' + esc(e.chains.slice(0, 2).join(', ')) + (e.chains.length > 2 ? ' +' + (e.chains.length - 2) : '') : '');
      return '<tr class="' + (e.watchlist ? 'on-watch' : '') + '" data-slug="' + esc(e.slug) + '" tabindex="0">' +
        '<td class="rank"><b>' + String(e.rank).padStart(2, '0') + '</b></td>' +
        '<td><span class="name">' + esc(e.name) + (e.watchlist ? '' : '') + '</span><span class="sub">' + sub + '</span></td>' +
        '<td class="cat">' + esc(e.category) + '</td>' +
        '<td class="num">' + usd(e.tvl_usd) + '</td>' +
        '<td class="num">' + pct(e.change_7d) + '</td>' +
        '<td class="age">' + age(e.days_without_token) + '</td>' +
        '<td class="value num"><span class="amount">' + usd(e.implied_value_usd) + '</span><span class="bar"><i style="width:' + share.toFixed(1) + '%"></i></span></td>' +
        '<td class="plan">' + e.farm_steps.length + ' steps</td>' +
      '</tr>';
    }).join('');

    return heroHtml() +
      controlsHtml() +
      '<p class="result-line"><strong>' + rows.length + '</strong> of ' + RADAR.pre_token + ' pre-token protocols' +
        (rows.length !== RADAR.pre_token ? ' match' : ' ranked') + ' · sorted by ' +
        ({ value: 'implied value', tvl: 'TVL', growth: '7-day growth', age: 'time without a token', name: 'name' }[state.sort]) +
        ' ' + chipsHtml(rows) + '</p>' +
      (rows.length === 0
        ? '<div class="board"><p class="empty">Nothing matches those filters. Reset them, or search another category.</p></div>'
        : '<div class="board"><table><thead><tr>' +
            '<th class="num" scope="col">#</th><th scope="col">Protocol</th><th scope="col">Category</th><th class="num" scope="col">TVL</th>' +
            '<th class="num" scope="col">7d</th><th scope="col">No token for</th><th class="num" scope="col">Implied value</th><th scope="col">Farm</th>' +
          '</tr></thead><tbody>' + body + '</tbody></table></div>');
  }

  /* ------------------------------------------------------------ detail */

  function detailHtml(slug) {
    var e = bySlug.get(slug);
    if (!e) return '<p class="empty">No protocol with that slug in the snapshot. <a href="#/">Back to the board</a>.</p>';
    var stat = cats.get(e.category) || { peers: 0, multiple: e.peer_multiple, comparables: [], protocols: 0, with_token: 0 };
    var prev = bySlug.get((RADAR.entries[e.rank - 2] || {}).slug);
    var next = bySlug.get((RADAR.entries[e.rank] || {}).slug);
    var peers = (stat.comparables || []).map(function (p) {
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num">' + usd(p.mcap_usd) + '</td><td class="num">' + mult(p.multiple) + '×</td></tr>';
    }).join('');

    return '' +
      '<a class="back" href="#/">← All ' + RADAR.pre_token + ' pre-token protocols</a>' +
      '<header class="detail-head">' +
        '<div class="rank-badge"><span>rank</span><b>' + e.rank + '</b></div>' +
        '<div class="detail-title">' +
          '<h1>' + esc(e.name) + '</h1>' +
          '<div class="detail-meta">' +
            '<span class="chip">' + esc(e.slug) + '</span>' +
            '<span class="chip">' + esc(e.category) + '</span>' +
            e.chains.map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') +
            (e.watchlist ? '<span class="chip watch">on the watchlist</span>' : '<span class="chip">found beyond the watchlist</span>') +
          '</div>' +
        '</div>' +
      '</header>' +
      '<p class="note"><b>Records no token.</b> DefiLlama records neither a CoinGecko id nor a symbol for ' + esc(e.name) + ', which is the signal this radar ranks on, not proof the protocol has none. Confirm on the protocol\'s own site before you spend anything.</p>' +
      '<div class="detail-grid">' +
        '<div>' +
          '<div class="section-title"><h2>What the launch would be worth</h2><span>every factor read from the snapshot</span></div>' +
          '<dl class="factors">' +
            '<div class="factor"><dt>Peer multiple</dt><dd>' + mult(e.peer_multiple) + '×</dd><p>' + (e.peer_sample > 0 ? e.peer_sample + ' ' + esc(e.category) + (e.peer_sample === 1 ? ' protocol' : ' protocols') + ' whose token trades, median mcap / TVL' + (e.peer_spread ? ' (' + mult(e.peer_spread[0]) + '×–' + mult(e.peer_spread[1]) + '× interquartile)' : '') + ', shrunk toward the snapshot median.' : 'No token-bearing peer in this category: the snapshot-wide median, shrunk, stands in.') + '</p></div>' +
            '<div class="factor"><dt>Momentum</dt><dd>' + e.momentum.toFixed(3) + '×</dd><p>Seven-day TVL change of ' + (e.change_7d == null ? 'none reported' : (e.change_7d > 0 ? '+' : '') + e.change_7d.toFixed(1) + '%') + ', capped at ±40%, at 0.004 per point.</p></div>' +
            '<div class="factor"><dt>Track record</dt><dd>' + e.seasoning.toFixed(3) + '×</dd><p>' + (e.days_without_token == null ? 'No listing day recorded' : age(e.days_without_token) + ' tracked without a token') + '; 0.08 per year, capped at three years, for held TVL.</p></div>' +
            '<div class="factor"><dt>Chain breadth</dt><dd>' + e.breadth.toFixed(3) + '×</dd><p>' + e.chains.length + ' chain' + (e.chains.length === 1 ? '' : 's') + ', at 0.015 each beyond the first, capped at 1.06.</p></div>' +
          '</dl>' +
          '<p class="math">' + usd(e.tvl_usd) + '<span class="eq">×</span>' + mult(e.peer_multiple) + '<span class="eq">×</span>' + e.momentum.toFixed(3) + '<span class="eq">×</span>' + e.seasoning.toFixed(3) + '<span class="eq">×</span>' + e.breadth.toFixed(3) + '<span class="eq">=</span><b>' + usd(e.implied_value_usd) + '</b></p>' +
          '<div class="section-title" style="margin-top:32px"><h2>How it gets farmed</h2><span>' + e.farm_steps.length + ' steps · costs and times on each</span></div>' +
          '<ol class="plan-list">' + e.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
        '</div>' +
        '<aside>' +
          '<div class="side-card">' +
            '<p class="kicker">Implied launch value</p>' +
            '<p class="big">' + usd(e.implied_value_usd) + '<small>rank ' + e.rank + ' of ' + RADAR.pre_token + ' pre-token protocols</small></p>' +
            '<dl>' +
              '<div><dt>TVL</dt><dd>' + usd(e.tvl_usd) + '</dd></div>' +
              '<div><dt>7-day change</dt><dd>' + pct(e.change_7d) + '</dd></div>' +
              '<div><dt>Tracked since</dt><dd>' + esc(e.listed_at || 'not recorded') + '</dd></div>' +
              '<div><dt>Category</dt><dd>' + esc(e.category) + '</dd></div>' +
              '<div><dt>Token-bearing peers</dt><dd>' + stat.with_token + '</dd></div>' +
              '<div><dt>Farm steps</dt><dd>' + e.farm_steps.length + '</dd></div>' +
            '</dl>' +
          '</div>' +
          (peers ? '<div class="section-title" style="margin-top:26px"><h2>What peers trade at</h2><span>mcap / TVL</span></div>' +
            '<table class="peers"><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Multiple</th></tr></thead><tbody>' + peers + '</tbody></table>' : '') +
          '<div class="adjacent">' + (prev ? '<a href="#/p/' + esc(prev.slug) + '">← ' + esc(prev.name) + '</a>' : '<span></span>') + (next ? '<a href="#/p/' + esc(next.slug) + '">' + esc(next.name) + ' →</a>' : '') + '</div>' +
        '</aside>' +
      '</div>';
  }

  /* ------------------------------------------------------------ live + method */

  function liveHtml() {
    var body = RADAR.live.map(function (p) {
      return '<tr data-slug="' + esc(p.slug) + '"><td><span class="name">' + esc(p.name) + '</span><span class="sub">' + esc(p.slug) + (p.symbol ? ' · $' + esc(p.symbol) : '') + '</span></td>' +
        '<td class="cat">' + esc(p.category) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num">' + usd(p.mcap_usd) + '</td>' +
        '<td class="num">' + mult(p.multiple) + '×</td><td class="num">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
    return '' +
      '<div class="prose live-note">' +
        '<p class="eyebrow">The other side of the snapshot</p>' +
        '<h1>Protocols whose token already trades.</h1>' +
        '<p>These ' + (RADAR.protocols - RADAR.no_token) + ' protocols record a token, so they are not on the board: a launch that already happened has nothing left to farm. They are the calibration set. Every multiple on the board comes from their market caps against their TVL, which is why the radar shows them at all. The largest 80 by market cap are below.</p>' +
      '</div>' +
      '<div class="board"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap / TVL</th><th class="num">7d</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
      excludedHtml();
  }

  /* The third bucket: no token recorded, but not a launch to farm. Shown so the
     exclusions can be checked rather than taken on faith. */
  function excludedHtml() {
    var rows = RADAR.excluded.slice(0, 60).map(function (p) {
      return '<tr><td><span class="name">' + esc(p.name) + '</span><span class="sub">' + esc(p.slug) + '</span></td>' +
        '<td class="cat">' + esc(p.category) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="reason">' + esc(p.reason) + '</td></tr>';
    }).join('');
    return '<div class="prose" style="margin-top:44px">' +
        '<p class="eyebrow">Set aside, not ignored</p>' +
        '<h2 style="font-size:22px">Records no token, but not a launch to farm.</h2>' +
        '<p>' + RADAR.excluded.length + ' protocols record no token and are still not candidates: a wrapped, staked or bridged product of a token that trades, a centralised venue, or a numbered version of one already counted. The board leaves them out; the list is here so the rule can be checked. The largest 60 by TVL are shown.</p>' +
      '</div>' +
      '<div class="board"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Why it is set aside</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function methodHtml() {
    var catRows = RADAR.categories.filter(function (c) { return c.protocols >= 3; }).map(function (c) {
      return '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.protocols + '</td><td class="num">' + c.with_token + '</td><td class="num">' + c.peers + '</td>' +
        '<td class="num">' + (c.median_multiple == null ? '<span class="muted">—</span>' : mult(c.median_multiple) + '×') + '</td><td class="num">' + mult(c.multiple) + '×</td></tr>';
    }).join('');
    return '' +
      '<div class="prose">' +
        '<p class="eyebrow">The method</p>' +
        '<h1>Value from the snapshot, not from a list of names.</h1>' +
        '<p>Nothing on this page is hand-ranked. Every figure comes from the ten fields DefiLlama gave each protocol, and every parameter below is fixed in <code>lib/model.ts</code>, so the same snapshot always produces the same board.</p>' +
        '<div class="steps">' +
          '<div class="step-card"><span class="n">01</span><h3>Split the field</h3><p>A protocol that records a CoinGecko id or a symbol has a token that trades: ' + (RADAR.protocols - RADAR.no_token) + ' of ' + RADAR.protocols + '. Of the ' + RADAR.no_token + ' that record none, ' + RADAR.excluded.length + ' are set aside as a wrapped, staked or bridged product of one that trades, a venue or a numbered version, leaving ' + RADAR.pre_token + ' ranked: all of them, not only the ' + RADAR.watchlist_size + ' on the watchlist floor.</p></div>' +
          '<div class="step-card"><span class="n">02</span><h3>Read the peers\' multiple</h3><p>For each category, take market cap ÷ TVL for every protocol whose token trades, clamp each ratio to 0.01–5 so one outlier cannot set the price, and take the median. With fewer than a handful of peers the median is shrunk toward the snapshot-wide ' + mult(RADAR.global_multiple) + '×, so thin categories lean on the whole market.</p></div>' +
          '<div class="step-card"><span class="n">03</span><h3>Apply it to the TVL</h3><p>The category multiple times the protocol\'s TVL is the base. Growth and time adjust it: seven-day TVL change at 0.004 a point (capped ±40%), years tracked without a token at 0.08 a year (capped at three), and 0.015 for each chain beyond the first.</p></div>' +
          '<div class="step-card"><span class="n">04</span><h3>Rank and gate</h3><p>Sort by implied value, force strict order, and check the board before writing it: 100–4,000 rows, ranks 1–N, values non-increasing, every watchlist slug covered, and 3–12 farm steps of 20–600 characters on each row.</p></div>' +
        '</div>' +
        '<h2>What the model is not</h2>' +
        '<p>It is not a price target and not a launch forecast. A multiple borrowed from peers says what the market pays for a dollar of TVL in that category today; it does not say a token will exist, when, or that it will trade at that value. The snapshot is one frozen fetch (' + esc(RADAR.source) + '), and a protocol whose token DefiLlama does not carry is a gap in the record, not a promise.</p>' +
        '<h2>Categories and the multiple each uses</h2>' +
        '<p>The multiple is the model\'s only big lever, so it is shown in full. Peers are the protocols in the category whose token trades and whose market cap is recorded.</p>' +
      '</div>' +
      '<div class="board"><table class="cat-table"><thead><tr><th>Category</th><th class="num">Protocols</th><th class="num">With a token</th><th class="num">Peers</th><th class="num">Median multiple</th><th class="num">Used</th></tr></thead><tbody>' + catRows + '</tbody></table></div>';
  }

  /* ------------------------------------------------------------ routing */

  function route() {
    var hash = location.hash.replace(/^#/, '').split('?')[0];
    var view = 'board';
    if (hash.indexOf('/p/') === 0) view = 'detail';
    else if (hash === '/live') view = 'live';
    else if (hash === '/method') view = 'method';

    document.querySelectorAll('.nav a').forEach(function (a) {
      if (a.getAttribute('data-nav') === view || (view === 'detail' && a.getAttribute('data-nav') === 'board')) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    if (view === 'detail') {
      app.innerHTML = detailHtml(decodeURIComponent(hash.slice(3)));
    } else if (view === 'live') {
      app.innerHTML = liveHtml();
    } else if (view === 'method') {
      app.innerHTML = methodHtml();
    } else {
      app.innerHTML = boardHtml();
      wireBoard();
    }
    window.scrollTo(0, 0);
  }

  function wireBoard() {
    var q = document.getElementById('q');
    var cat = document.getElementById('cat');
    var chain = document.getElementById('chain');
    var sort = document.getElementById('sort');
    var watch = document.getElementById('watch');
    var reset = document.getElementById('reset');

    function apply() {
      state.q = q.value;
      state.category = cat.value;
      state.chain = chain.value;
      state.sort = sort.value;
      state.watch = watch.checked;
      app.innerHTML = boardHtml();
      wireBoard();
      var again = document.getElementById('q');
      if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
    }

    if (q) q.addEventListener('input', apply);
    if (cat) cat.addEventListener('change', apply);
    if (chain) chain.addEventListener('change', apply);
    if (sort) sort.addEventListener('change', apply);
    if (watch) watch.addEventListener('change', apply);
    if (reset) reset.addEventListener('click', function () {
      state = { q: '', category: '', chain: '', sort: 'value', watch: false };
      app.innerHTML = boardHtml();
      wireBoard();
    });

    app.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      var go = function () { location.hash = '#/p/' + encodeURIComponent(tr.getAttribute('data-slug')); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
    });
  }

  /* ------------------------------------------------------------ stamp */

  document.getElementById('stamp').textContent = 'snapshot ' + RADAR.as_of + ' · ' + RADAR.protocols + ' protocols · ' + RADAR.pre_token + ' ranked';
  document.getElementById('foot-meta').textContent = 'source: ' + RADAR.source;

  readFilters();
  window.addEventListener('hashchange', route);
  route();
})();
