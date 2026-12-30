/* CycleTrader — client-side PancakeSwap V3 cycle engine + cinematic three.js scene */
const $ = id => document.getElementById(id);
const Q96 = 1n << 96n;
const ROUTER = '0x1b81D678ffb9C0263b24A97847620C99d213eB14'; // PancakeSwap V3 SwapRouter (Base)
const PRIO = 1000000n; // 0.001 gwei — Base minimum priority fee
const FEE = 100;       // 0.01% pool fee tier

const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address,address) view returns (uint256)',
  'function approve(address,uint256) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
];
const ROUTER_ABI = [
  'function exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160)) payable returns (uint256)',
  'function exactOutputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160)) payable returns (uint256)',
  'function factory() view returns (address)',
];
const POOL_ABI = ['function liquidity() view returns (uint128)', 'function token0() view returns (address)', 'function token1() view returns (address)', 'function factory() view returns (address)'];

const S = { provider:null, wallet:null, pool:null, sqrtP:0n, L:0n, qDec:18, tDec:18,
            qSym:'QUOTE', tSym:'TOKEN', quoteIs0:true, running:false, t0:null, t1:null };

/* ================= router (pages) ================= */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-page]');
  if (!el) return;
  e.preventDefault();
  const p = el.dataset.page;
  document.querySelectorAll('.page').forEach(s => s.classList.toggle('active', s.id === 'page-' + p));
  document.querySelectorAll('.nav-link').forEach(a => a.classList.toggle('active', a.dataset.page === p));
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ================= toasts ================= */
function toast(msg, cls='') {
  const d = document.createElement('div');
  d.className = 'toast ' + cls;
  d.textContent = msg;
  $('toasts').appendChild(d);
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 320); }, 4200);
}

/* ================= logging ================= */
function log(msg, cls='') {
  const d = document.createElement('div');
  d.className = 'logline ' + cls;
  d.textContent = new Date().toLocaleTimeString() + '  ' + msg;
  $('log').appendChild(d);
  $('log').scrollTop = 1e9;
}
function logTx(h) {
  const d = document.createElement('div');
  d.className = 'logline tx';
  d.innerHTML = `tx <a href="https://basescan.org/tx/${h}" target="_blank">${h.slice(0,20)}…${h.slice(-8)}</a>`;
  $('log').appendChild(d);
  $('log').scrollTop = 1e9;
}

/* ================= CL math (BigInt) — verified vs python reference ================= */
function inForOutY(outY) {                       // pay quote(0) to get outY of token(1)
  const newS = S.sqrtP - outY * Q96 / S.L;
  const inX = S.L * Q96 * (S.sqrtP - newS) / (S.sqrtP * newS);
  return inX * 10001n / 10000n;                  // +0.01% fee
}
function outXForInY(inY) {                       // sell inY of token(1) for quote(0)
  const net = inY * 10000n / 10001n;
  const newS = S.sqrtP + net * Q96 / S.L;
  return S.L * Q96 * (newS - S.sqrtP) / (newS * S.sqrtP);
}

/* ================= fees ================= */
async function feeOverrides(gasLimit) {
  const blk = await S.provider.getBlock('latest');
  const base = blk.baseFeePerGas || ethers.BigNumber.from(5000000);
  return { gasLimit, maxFeePerGas: base.mul(2).add(ethers.BigNumber.from(PRIO.toString())),
           maxPriorityFeePerGas: ethers.BigNumber.from(PRIO.toString()) };
}

/* ================= config persistence (never the key) ================= */
function saveCfg() {
  const { value: rpc } = $('inRpc'), { value: quote } = $('inQuote'), { value: token } = $('inToken'),
        { value: pool } = $('inPool'), { value: amount } = $('inAmount'),
        { value: cycles } = $('inCycles'), { value: slip } = $('inSlip');
  localStorage.setItem('ct_cfg', JSON.stringify({ rpc, quote, token, pool, amount, cycles, slip }));
}
function loadCfg() {
  try {
    const c = JSON.parse(localStorage.getItem('ct_cfg') || 'null');
    if (!c) return;
    ['rpc','quote','token','pool','amount','cycles','slip'].forEach(k => {
      const id = 'in' + k[0].toUpperCase() + k.slice(1);
      if (c[k] && $(id)) $(id).value = c[k];
    });
  } catch(e){}
}

/* ================= load pool ================= */
async function loadPool() {
  saveCfg();
  const rpc = $('inRpc').value.trim();
  const poolAddr = $('inPool').value.trim();
  S.provider = new ethers.providers.JsonRpcProvider(rpc);
  log(`rpc ${rpc} · chain ${await S.provider.getNetwork().then(n=>n.chainId)}`);

  const pool = new ethers.Contract(poolAddr, POOL_ABI, S.provider);
  const [factory, t0, t1, L] = await Promise.all([pool.factory(), pool.token0(), pool.token1(), pool.liquidity()]);
  S.L = L.toBigInt(); S.t0 = t0; S.t1 = t1;

  // auto router verification
  let routerOk = false;
  try { routerOk = (await new ethers.Contract(ROUTER, ['function factory() view returns (address)'], S.provider).factory()).toLowerCase() === factory.toLowerCase(); } catch(e){}
  setChip('chipRouter', routerOk ? `Router: auto-verified ${ROUTER.slice(0,8)}…` : 'Router: factory mismatch — check pool', routerOk ? 'ok' : 'warn');
  if (!routerOk) toast('Router factory mismatch — verify pool!', 'err');

  // map user tokens to pool token0/token1
  const qAddr = $('inQuote').value.trim();
  S.quoteIs0 = t0.toLowerCase() === qAddr.toLowerCase();
  const t0c = new ethers.Contract(t0, ERC20_ABI, S.provider);
  const t1c = new ethers.Contract(t1, ERC20_ABI, S.provider);
  S.qDec = S.quoteIs0 ? await t0c.decimals() : await t1c.decimals();
  S.tDec = S.quoteIs0 ? await t1c.decimals() : await t0c.decimals();
  try { S.qSym = await (S.quoteIs0 ? t0c : t1c).symbol(); } catch(e){}
  try { S.tSym = await (S.quoteIs0 ? t1c : t0c).symbol(); } catch(e){}
  setChip('chipPair', `Pair: ${S.qSym}/${S.tSym} · fee ${FEE/100}%`, 'ok');

  // slot0 raw (fork-safe, hex must carry 0x prefix for BigInt)
  const raw = await S.provider.call({ to: poolAddr, data: '0x3850c7bd' });
  S.sqrtP = BigInt('0x' + raw.slice(2, 66));
  const price = Number(S.sqrtP) / 2**96; const hprice = price * price;   // token1 per token0 (raw)
  const human = hprice * 10 ** (S.qDec - S.tDec);                        // TOKEN per QUOTE
  const shown = human < 0.0001 ? human.toExponential(2) : human.toFixed(6);
  $('kPrice').textContent = shown;
  $('stPrice').textContent = shown + ' ' + S.tSym + '/' + S.qSym;
  $('kLiq').textContent = compact(S.L);
  $('stSym').textContent = S.tSym.slice(0, 6).toUpperCase();

  // wallet
  const pk = $('inPk').value.trim();
  if (pk) {
    S.wallet = new ethers.Wallet(pk, S.provider);
    $('walletChip').innerHTML = '<span class="dot"></span>' + S.wallet.address.slice(0,8) + '…' + S.wallet.address.slice(-6);
    $('walletChip').classList.add('on');
    await refreshBalances();
  } else {
    setChip('chipBal', 'Balances: enter private key', 'warn');
  }
  estRefresh();
  $('btnStart').disabled = !pk;
  window.dispatchEvent(new CustomEvent('ct-pulse'));
  toast(`Pool loaded — ${S.tSym}/${S.qSym}`, 'ok');
  log(`pool loaded · L=${compact(S.L)} · ${pk?'wallet ready':'no key yet'}`, 'ok');
}

async function refreshBalances() {
  const qAddr = $('inQuote').value.trim(), tAddr = $('inToken').value.trim();
  const gas = await S.provider.getBalance(S.wallet.address);
  $('kGas').textContent = Number(ethers.utils.formatEther(gas)).toFixed(6);
  $('stGas').textContent = Number(ethers.utils.formatEther(gas)).toFixed(6);
  const [qb, tb] = await Promise.all([
    new ethers.Contract(qAddr, ERC20_ABI, S.provider).balanceOf(S.wallet.address),
    new ethers.Contract(tAddr, ERC20_ABI, S.provider).balanceOf(S.wallet.address)]);
  setChip('chipBal', `${S.qSym} ${fmt(qb.toBigInt(), S.qDec)} · ${S.tSym} ${fmt(tb.toBigInt(), S.tDec)}`, 'ok');
  return { qb: qb.toBigInt(), tb: tb.toBigInt() };
}

/* ================= estimates ================= */
function amountRaw() { return ethers.utils.parseUnits($('inAmount').value.trim() || '0', S.tDec).toBigInt(); }
function estRefresh() {
  if (!S.sqrtP || !S.L) return;
  const a = amountRaw();
  if (!a) return;
  const buy = inForOutY(a), sell = outXForInY(a);
  $('stBuy').textContent = fmt(buy, S.qDec) + ' ' + S.qSym;
  $('stSell').textContent = fmt(sell, S.qDec) + ' ' + S.qSym;
  $('stNet').textContent = '−' + fmt(buy - sell, S.qDec) + ' ' + S.qSym;
}
function fmt(v, dec) {
  const n = Number(v) / 10 ** dec;
  return n.toLocaleString('en-US', {maximumFractionDigits: dec > 2 ? 4 : 2});
}
function compact(n) {
  n = Number(n);
  if (n >= 1e24) return (n/1e24).toFixed(2)+'e24'; if (n >= 1e18) return (n/1e18).toFixed(1)+'e18';
  if (n >= 1e12) return (n/1e12).toFixed(1)+'e12'; return n.toExponential(1);
}
function setChip(id, txt, cls) { const e = $(id); e.textContent = txt; e.className = 'chip ' + (cls||''); }

/* ================= approvals ================= */
async function ensureAllowance(tokenAddr, needRaw) {
  const c = new ethers.Contract(tokenAddr, ERC20_ABI, S.wallet);
  const cur = await c.allowance(S.wallet.address, ROUTER);
  if (cur.gte(ethers.BigNumber.from(needRaw.toString()))) return;
  log(`approving ${tokenAddr.slice(0,8)}… to router`);
  toast('Sending approval…');
  const tx = await c.approve(ROUTER, ethers.constants.MaxUint256, await feeOverrides(80000));
  logTx(tx.hash);
  await tx.wait(1);
  log('approval confirmed', 'ok');
  toast('Approval confirmed', 'ok');
}

/* ================= history ================= */
function pushHist(rec) {
  const h = JSON.parse(localStorage.getItem('ct_hist') || '[]');
  h.push(rec);
  localStorage.setItem('ct_hist', JSON.stringify(h.slice(-200)));
  renderHist();
}
function renderHist() {
  const h = JSON.parse(localStorage.getItem('ct_hist') || '[]');
  const tb = $('histTable').querySelector('tbody');
  tb.innerHTML = '';
  [...h].reverse().forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${r.n}</td><td>${r.time}</td><td>${r.amount}</td>
      <td>${r.cost}</td><td>${r.ret}</td>
      <td><a href="https://basescan.org/tx/${r.buyTx}" target="_blank">buy</a> · <a href="https://basescan.org/tx/${r.sellTx}" target="_blank">sell</a></td>`;
    tb.appendChild(tr);
  });
  const sum = k => h.reduce((a, r) => a + (parseFloat(r[k]) || 0), 0);
  countTo($('aCycles'), h.length);
  countTo($('aVol'), sum('amountTokens'));
  countTo($('aCost'), sum('net'));
  countTo($('aTxs'), h.length * 2);
}
function countTo(el, val) {
  const from = parseFloat(el.textContent) || 0, t0 = performance.now();
  (function step() {
    const p = Math.min(1, (performance.now() - t0) / 600);
    el.textContent = (from + (val - from) * (1 - Math.pow(1 - p, 3))).toLocaleString('en-US', {maximumFractionDigits: 2});
    if (p < 1) requestAnimationFrame(step);
  })();
}

/* ================= engine ================= */
async function runCycles() {
  if (S.running) return;
  const cycles = parseInt($('inCycles').value) || 1;
  const slip = parseFloat($('inSlip').value) || 2;
  const qAddr = $('inQuote').value.trim(), tAddr = $('inToken').value.trim();
  const amtHuman = $('inAmount').value.trim();
  S.running = true;
  $('btnStart').disabled = true; $('btnStop').disabled = false;
  $('stStatus').textContent = 'running';
  log(`=== start · ${cycles} cycles · ${amtHuman} ${S.tSym} · slip ${slip}% ===`, 'ok');
  toast(`Engine started — ${cycles} cycles`, 'ok');

  const qIs0 = S.t0.toLowerCase() === qAddr.toLowerCase();
  const tokenIn0 = qIs0 ? qAddr : tAddr, tokenOut0 = qIs0 ? tAddr : qAddr; // buy: in=quote out=token

  try {
    for (let c = 1; c <= cycles && S.running; c++) {
      $('stDone').textContent = `${c-1} / ${cycles}`;
      $('bar').style.width = ((c-1)/cycles*100) + '%';
      const a = amountRaw();
      const cap = inForOutY(a) * BigInt(Math.round((1 + slip/100) * 1000)) / 1000n;
      const estCost = fmt(cap, S.qDec);

      // BUY exactOutputSingle
      await ensureAllowance(tokenIn0, cap);
      log(`#${c} BUY ${amtHuman} ${S.tSym} (cap ${estCost} ${S.qSym})`);
      const deadline = Math.floor(Date.now()/1000) + 900;
      const router = new ethers.Contract(ROUTER, ROUTER_ABI, S.wallet);
      const buyTx = await router.exactOutputSingle(
        [tokenIn0, tokenOut0, FEE, S.wallet.address, deadline, a.toString(), cap.toString(), 0],
        await feeOverrides(320000));
      logTx(buyTx.hash);
      const br = await buyTx.wait(1);
      if (br.status !== 1) throw new Error('buy reverted');
      window.dispatchEvent(new CustomEvent('ct-pulse'));
      toast(`#${c} buy confirmed`, 'ok');

      // SELL exactInputSingle (exact amount back)
      let sellRaw = a;
      const tb = await new ethers.Contract(tokenOut0, ERC20_ABI, S.wallet).balanceOf(S.wallet.address);
      if (tb.lt(ethers.BigNumber.from(a.toString()))) sellRaw = tb.toBigInt();
      const estOut = outXForInY(sellRaw);
      const minOut = estOut * BigInt(10000 - Math.round(slip*100)) / 10000n;
      const retHuman = fmt(estOut, S.qDec);
      log(`#${c} SELL ${fmt(sellRaw, S.tDec)} ${S.tSym} (min ${fmt(minOut, S.qDec)} ${S.qSym})`);
      await ensureAllowance(tokenOut0, sellRaw);
      const sellTx = await router.exactInputSingle(
        [tokenOut0, tokenIn0, FEE, S.wallet.address, deadline, sellRaw.toString(), minOut.toString(), 0],
        await feeOverrides(320000));
      logTx(sellTx.hash);
      const sr = await sellTx.wait(1);
      if (sr.status !== 1) throw new Error('sell reverted');
      window.dispatchEvent(new CustomEvent('ct-pulse'));
      toast(`#${c} cycle complete`, 'ok');

      await refreshBalances();
      $('stDone').textContent = `${c} / ${cycles}`;
      $('bar').style.width = (c/cycles*100) + '%';
      pushHist({ n: c, time: new Date().toLocaleTimeString(), amount: amtHuman,
                 amountTokens: parseFloat(amtHuman) || 0, cost: estCost, ret: retHuman,
                 net: (parseFloat(estCost) || 0) - (parseFloat(retHuman) || 0),
                 buyTx: buyTx.hash, sellTx: sellTx.hash });
      log(`#${c} cycle complete`, 'ok');
    }
    log(S.running ? `=== all ${cycles} cycles done ===` : '=== stopped by user ===', 'ok');
    if (S.running) toast('All cycles done', 'ok');
  } catch (e) {
    log('ERROR: ' + (e.reason || e.message || e), 'err');
    toast('Error: ' + (e.reason || e.message || e).slice(0, 90), 'err');
  }
  S.running = false;
  $('stStatus').textContent = 'idle';
  $('btnStart').disabled = false; $('btnStop').disabled = true;
}

/* ================= three.js cinematic scene ================= */
(function scene() {
  const canvas = $('scene3d');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const sc = new THREE.Scene();
  sc.fog = new THREE.FogExp2(0x07090f, 0.05);
  const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  cam.position.set(0, 0.6, 5.2);

  // lights
  sc.add(new THREE.AmbientLight(0x24335c, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 6, 5); sc.add(key);
  const blue = new THREE.PointLight(0x0052ff, 2.6, 22); blue.position.set(-4.5, 2, 2); sc.add(blue);
  const cyan = new THREE.PointLight(0x00c8ff, 2.0, 16); cyan.position.set(4.5, -2, 3.5); sc.add(cyan);

  // soft glow sprite behind coin
  function glowTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    const rg = g.createRadialGradient(128,128,10,128,128,128);
    rg.addColorStop(0,'rgba(40,90,255,.85)'); rg.addColorStop(.45,'rgba(20,60,190,.28)'); rg.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0,0,256,256);
    return new THREE.CanvasTexture(cv);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), blending:THREE.AdditiveBlending, transparent:true, opacity:.9, depthWrite:false }));
  glow.scale.set(7.5, 7.5, 1); glow.position.z = -1.6; sc.add(glow);

  // coin face texture
  function faceTex(sym) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    const rg = g.createRadialGradient(256,256,60,256,256,256);
    rg.addColorStop(0,'#1b2a4d'); rg.addColorStop(.75,'#0e1830'); rg.addColorStop(1,'#0a1224');
    g.fillStyle = rg; g.fillRect(0,0,512,512);
    g.strokeStyle = '#2e5fd0'; g.lineWidth = 10;
    g.beginPath(); g.arc(256,256,225,0,7); g.stroke();
    g.strokeStyle = '#4d8dff'; g.lineWidth = 3;
    g.beginPath(); g.arc(256,256,195,0,7); g.stroke();
    for (let i = 0; i < 60; i++) {
      const a = i/60*Math.PI*2;
      g.strokeStyle = i%5 ? 'rgba(90,140,255,.35)' : '#4d8dff';
      g.lineWidth = i%5 ? 2 : 4;
      g.beginPath();
      g.moveTo(256+Math.cos(a)*215, 256+Math.sin(a)*215);
      g.lineTo(256+Math.cos(a)*238, 256+Math.sin(a)*238);
      g.stroke();
    }
    g.fillStyle = '#dfeaff'; g.font = '800 105px Inter,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(sym, 256, 252);
    g.fillStyle = 'rgba(140,180,255,.8)'; g.font = '600 24px monospace';
    g.fillText('BASE · V3', 256, 348);
    return new THREE.CanvasTexture(cv);
  }

  let symbol = '5K';
  const group = new THREE.Group(); sc.add(group);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.22, 128, 1, false),
    new THREE.MeshStandardMaterial({ color:0x7d94d8, metalness:.95, roughness:.22 }));
  body.rotation.x = Math.PI/2; group.add(body);
  const faceGeo = new THREE.CircleGeometry(1.28, 128);
  const f1 = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ map:faceTex(symbol), metalness:.55, roughness:.38 }));
  f1.position.z = 0.115; group.add(f1);
  const f2 = f1.clone(); f2.position.z = -0.115; f2.rotation.y = Math.PI; group.add(f2);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.035, 24, 140),
    new THREE.MeshStandardMaterial({ color:0x4d8dff, metalness:.9, roughness:.25, emissive:0x0a2a66, emissiveIntensity:.6 }));
  rim.rotation.x = Math.PI/2; group.add(rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.012, 16, 120),
    new THREE.MeshStandardMaterial({ color:0x00c8ff, metalness:.85, roughness:.3, emissive:0x0a4a66, emissiveIntensity:.5 }));
  inner.rotation.x = Math.PI/2; group.add(inner);

  // orbit rings + satellites
  const sats = [];
  [[2.3, .45, 0x3d7bff], [2.7, -.3, 0x00c8ff], [3.05, .12, 0x7fb0ff]].forEach(([r, tilt, col], i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 8, 160),
      new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:.28 }));
    ring.rotation.x = Math.PI/2 + tilt; sc.add(ring);
    const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.09),
      new THREE.MeshStandardMaterial({ color:col, metalness:.9, roughness:.25, emissive:col, emissiveIntensity:.5 }));
    sat.userData = { r, tilt, a: i*2.1, speed: .55 + i*.17 };
    sc.add(sat); sats.push(sat);
  });

  // grid floor
  const grid = new THREE.GridHelper(34, 46, 0x0d2444, 0x0a1830);
  grid.position.y = -2.3; sc.add(grid);

  // starfield
  const N = 1200, pos = new Float32Array(N*3);
  for (let i = 0; i < N; i++) {
    const r = 3 + Math.random()*9, t = Math.random()*Math.PI*2, p = Math.acos(2*Math.random()-1);
    pos[i*3] = r*Math.sin(p)*Math.cos(t); pos[i*3+1] = r*Math.sin(p)*Math.sin(t); pos[i*3+2] = r*Math.cos(p);
  }
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(pgeo, new THREE.PointsMaterial({ color:0x5d8dff, size:0.02, transparent:true, opacity:.7 }));
  sc.add(stars);

  // shockwaves
  const waves = [];
  function shock() {
    const m = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.42, 90),
      new THREE.MeshBasicMaterial({ color:0x4d9dff, transparent:true, opacity:.85, side:THREE.DoubleSide }));
    m.rotation.x = Math.PI/2; sc.add(m); waves.push({ m, t0: performance.now() });
  }

  let scale = 1, target = 1, spinBoost = 0, userRot = 0, dragging = false, lastX = 0;
  addEventListener('ct-pulse', () => {
    target = 1.2; spinBoost = .35; shock();
    if (S.tSym && S.tSym !== 'TOKEN') {
      const s = S.tSym.slice(0,4).toUpperCase();
      if (s !== symbol) { symbol = s;
        f1.material.map = faceTex(symbol); f1.material.needsUpdate = true;
        f2.material.map = f1.material.map; f2.material.needsUpdate = true; }
    }
  });
  canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; });
  addEventListener('pointerup', () => dragging = false);
  addEventListener('pointermove', e => {
    if (dragging) { userRot += (e.clientX - lastX) * .006; lastX = e.clientX; }
  });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const t0 = performance.now();
  (function anim() {
    requestAnimationFrame(anim);
    const t = (performance.now() - t0)/1000;
    scale += (target - scale)*.08; target += (1 - target)*.06;
    group.scale.setScalar(scale);
    spinBoost *= .96;
    group.rotation.y = t*(0.55 + spinBoost) + userRot;
    group.rotation.x = Math.sin(t*.5)*.12 + .15;
    group.position.y = Math.sin(t*1.1)*.1;
    stars.rotation.y = t*.03;
    glow.material.opacity = .75 + Math.sin(t*2.2)*.15 + spinBoost;
    sats.forEach(s => {
      const a = s.userData.a + t*s.userData.speed;
      s.position.set(Math.cos(a)*s.userData.r, Math.sin(a)*s.userData.r*Math.sin(s.userData.tilt)*2 + Math.sin(t+a)*.06, Math.sin(a)*s.userData.r);
      s.rotation.y = t*2;
    });
    for (let i = waves.length-1; i >= 0; i--) {
      const w = waves[i], p = (performance.now() - w.t0)/900;
      if (p >= 1) { sc.remove(w.m); w.m.geometry.dispose(); w.m.material.dispose(); waves.splice(i,1); continue; }
      w.m.scale.setScalar(1 + p*4.5);
      w.m.material.opacity = .85*(1-p);
    }
    renderer.render(sc, cam);
  })();
})();

/* ================= wiring ================= */
$('btnLoad').onclick = () => loadPool().catch(e => { log('load error: ' + (e.reason||e.message||e), 'err'); toast('Load failed: ' + (e.reason||e.message||e).slice(0,80), 'err'); });
$('btnStart').onclick = runCycles;
$('btnStop').onclick = () => { S.running = false; toast('Stopping after this tx…'); };
$('btnClear').onclick = () => { localStorage.removeItem('ct_hist'); renderHist(); toast('History cleared'); };
['inAmount','inCycles','inSlip'].forEach(id => $(id).addEventListener('input', () => { saveCfg(); estRefresh(); }));
loadCfg();
renderHist();
log('CycleTrader ready — open the Engine page, load the pool, run cycles', 'dim');
