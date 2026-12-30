// Ported from the original app.js. Trading logic is unchanged apart from cutscene hooks.
import { ethers } from 'ethers';

export function initEngine() {
/* CycleTrader — client-side PancakeSwap V3 cycle engine + cinematic three.js scene */
const cut = (type, data = {}) => window.dispatchEvent(new CustomEvent('ct-cut', { detail: { type, sym: S.tSym, quote: S.qSym, ...data } }));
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
  window.dispatchEvent(new CustomEvent('ct-page', { detail: p }));
});

/* ================= toasts ================= */
function toast(msg, cls='') {
  const d = document.createElement('div');
  d.className = 'toast ' + cls;
  const icon = document.createElement('i');
  icon.textContent = cls === 'ok' ? '✓' : cls === 'err' ? '!' : '↗';
  const body = document.createElement('div');
  const title = document.createElement('b');
  title.textContent = cls === 'ok' ? 'Success' : cls === 'err' ? 'Attention' : 'Notice';
  const text = document.createElement('span');
  text.textContent = msg;
  body.append(title, text);
  d.append(icon, body, document.createElement('em'));
  d.onclick = () => d.remove();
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
  setChip('chipPair', `Pair: ${S.qSym}/${S.tSym} · fee ${FEE/10000}%`, 'ok');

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
  if (!S.quoteIs0) {
    log('quote token is not token0 of this pool: swap direction and estimates would be wrong, start locked', 'err');
    toast('Unsupported token order — start locked', 'err');
  }
  $('btnStart').disabled = !pk || !routerOk || !S.quoteIs0;
  cut('load', { routerOk, price: shown, liquidity: compact(S.L) });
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
  cut('approve', { token: tokenAddr });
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
  $('btnStart').disabled = true; $('btnStop').disabled = false; $('btnSim').disabled = true;
  $('stStatus').textContent = 'running';
  log(`=== start · ${cycles} cycles · ${amtHuman} ${S.tSym} · slip ${slip}% ===`, 'ok');
  toast(`Engine started — ${cycles} cycles`, 'ok');

  const qIs0 = S.t0.toLowerCase() === qAddr.toLowerCase();
  const tokenIn0 = qIs0 ? qAddr : tAddr, tokenOut0 = qIs0 ? tAddr : qAddr; // buy: in=quote out=token

  lockInputs(true);
  cut('start', { cycles, amount: amtHuman });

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
      cut('buy', { n: c, cycles, amount: amtHuman, limit: estCost, tx: buyTx.hash });
      const br = await buyTx.wait(1);
      if (br.status !== 1) throw new Error('buy reverted');
      cut('pulse');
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
      cut('sell', { n: c, cycles, amount: fmt(sellRaw, S.tDec), limit: fmt(minOut, S.qDec), tx: sellTx.hash });
      const sr = await sellTx.wait(1);
      if (sr.status !== 1) throw new Error('sell reverted');
      cut('cycle', { n: c, cycles });
      toast(`#${c} cycle complete`, 'ok');

      await refreshBalances();
      $('stDone').textContent = `${c} / ${cycles}`;
      $('bar').style.width = (c/cycles*100) + '%';
      pushHist({ n: c, time: new Date().toLocaleTimeString(), amount: amtHuman,
                 amountTokens: parseFloat(amtHuman) || 0, cost: estCost, ret: retHuman,
                 net: (parseFloat(estCost.replace(/,/g, '')) || 0) - (parseFloat(retHuman.replace(/,/g, '')) || 0),
                 buyTx: buyTx.hash, sellTx: sellTx.hash });
      log(`#${c} cycle complete`, 'ok');
    }
    log(S.running ? `=== all ${cycles} cycles done ===` : '=== stopped by user ===', 'ok');
    if (S.running) toast('All cycles done', 'ok');
    cut(S.running ? 'done' : 'stopped', { cycles });
  } catch (e) {
    cut('error', { message: String(e.reason || e.message || e).slice(0, 160) });
    log('ERROR: ' + (e.reason || e.message || e), 'err');
    toast('Error: ' + (e.reason || e.message || e).slice(0, 90), 'err');
  }
  S.running = false;
  $('stStatus').textContent = 'idle';
  $('btnStart').disabled = false; $('btnStop').disabled = true; $('btnSim').disabled = false;
  lockInputs(false);
}

/* inputs are read on every cycle, so they are frozen while a run is in progress */
function lockInputs(on) {
  ['inRpc','inPk','inQuote','inToken','inPool','inAmount','inCycles','inSlip','btnLoad'].forEach(id => { $(id).disabled = on; });
}

/* ================= wiring ================= */
$('btnLoad').onclick = async () => {
  const btn = $('btnLoad');
  btn.disabled = true; btn.textContent = 'Loading…';
  $('btnStart').disabled = true;
  try { await loadPool(); }
  catch (e) {
    const msg = String(e.reason || e.message || e);
    log('load error: ' + msg, 'err');
    toast('Load failed: ' + msg.slice(0, 80), 'err');
  }
  btn.disabled = false; btn.textContent = '◈ Load pool & verify router';
};
/* a changed wallet or market has to be loaded again before Start unlocks */
['inRpc','inPk','inQuote','inToken','inPool'].forEach(id => $(id).addEventListener('input', () => { $('btnStart').disabled = true; }));
$('btnStart').onclick = () => {
  if (S.running) return;
  const cycles = parseInt($('inCycles').value) || 1;
  const a = amountRaw();
  const per = inForOutY(a) - outXForInY(a);
  window.dispatchEvent(new CustomEvent('ct-confirm', { detail: {
    pair: S.tSym + ' / ' + S.qSym, amount: $('inAmount').value.trim() + ' ' + S.tSym, cycles,
    slip: (parseFloat($('inSlip').value) || 2) + '%',
    per: fmt(per, S.qDec) + ' ' + S.qSym, total: fmt(per * BigInt(cycles), S.qDec) + ' ' + S.qSym,
    confirm: runCycles } }));
};
$('btnStop').onclick = () => { S.running = false; toast('Stopping after this cycle…'); };
$('btnClear').onclick = () => { localStorage.removeItem('ct_hist'); renderHist(); toast('History cleared'); };
['inAmount','inCycles','inSlip'].forEach(id => $(id).addEventListener('input', () => { saveCfg(); estRefresh(); }));
loadCfg();
renderHist();
log('Crypto Junkie ready — open Console, connect wallet & pool, run cycles', 'dim');
}
