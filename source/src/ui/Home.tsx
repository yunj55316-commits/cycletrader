import { memo } from "react";
import desk from "../assets/desk.webp";
import { NETWORKS } from "../launch/networks";
import type { NetworkId } from "../launch/types";
import ChainLogo from "./ChainLogo";
import Logo from "./Logo";
import TelegramPromo from "./TelegramPromo";
import TelegramIcon from "./TelegramIcon";
import { BOT_URL } from "./telegram";
import { HOW, openIntro, WHY } from "./content";

const CHAINS: NetworkId[] = ["solana", "bnb", "eth", "base"];
const pick = (id: NetworkId) => window.dispatchEvent(new CustomEvent("cj-network", { detail: id }));

// Static markup: the cycle engine updates the KPI nodes by id, so this never re-renders.
function Home() {
  return (
    <section className="page active" id="page-dash">
      <header className="hero">
        <div className="hero-left">
          <div className="pill"><span className="pulse-dot" />SOL · BNB · ETH · BASE</div>
          <h1 className="drip-title"><span className="sr-only">Crypto Junkie: </span>Launch coins without logging off.</h1>
          <p className="sub">One Junkie launchpad for four chains. Your wallet signs, your keys stay with you, and every launch is rehearsed before it goes live.</p>
          <div className="hero-ctas">
            <button className="btn btn-primary big" data-page="create">🚀 Launch a coin</button>
            <a className="btn big tg-btn" href={BOT_URL} target="_blank" rel="noopener noreferrer"><TelegramIcon />Launch on Telegram</a>
            <button className="btn btn-ghost big" onClick={openIntro}>▶ Watch intro</button>
            <button className="btn btn-ghost big" data-page="engine">Console</button>
          </div>
        </div>
        <div className="hero-right">
          <div className="hero-brand">
            <Logo full className="hero-logo" />
          </div>
          <div className="scene-overlay">
            <div className="s-tag" id="stSym">TOKEN</div>
            <div className="s-tag dim" id="stPrice">$—</div>
          </div>
        </div>
      </header>

      <TelegramPromo />

      <div className="chains">
        {CHAINS.map((id) => (
          <button key={id} type="button" className="chain-card" data-page="create" onClick={() => pick(id)} style={{ "--accent": NETWORKS[id].color } as React.CSSProperties}>
            <ChainLogo id={id} />
            <b>Junkie {id === "base" ? "Base" : NETWORKS[id].coin}</b>
            <span>{NETWORKS[id].blurb}</span>
            <small>powered by {NETWORKS[id].engine} →</small>
          </button>
        ))}
      </div>

      <h2 className="sec">How it <span className="grad">works</span></h2>
      <ol className="how">
        {HOW.map(([title, text], i) => (
          <li key={title}><i>{i + 1}</i><b>{title}</b><p>{text}</p></li>
        ))}
      </ol>

      <h2 className="sec">Why <span className="grad">Junkie</span></h2>
      <div className="why">
        {WHY.map(([icon, title, text]) => (
          <article key={title}><i aria-hidden="true">{icon}</i><div><b>{title}</b><p>{text}</p></div></article>
        ))}
      </div>

      <div className="kpi-row">
        <div className="kpi"><b id="kPrice">—</b><label>Pool price</label></div>
        <div className="kpi"><b id="kLiq">—</b><label>Liquidity</label></div>
        <div className="kpi"><b>0.01%</b><label>Fee tier</label></div>
        <div className="kpi"><b id="kGas">—</b><label>Gas balance</label></div>
      </div>

      <figure className="poster">
        <img src={desk} alt="A tired trader at a desk full of charts and energy drink cans" />
        <figcaption><Logo className="poster-logo" />Chronically online. Keys stay local.</figcaption>
      </figure>
    </section>
  );
}

export default memo(Home);
