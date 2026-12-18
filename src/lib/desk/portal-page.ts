import { esc, longDate, rand } from "./invoice";
import type { PortalView } from "./portal";

/* ------------------------------------------------------------------ */
/*  The client portal page (app/portal/[token])                        */
/*                                                                     */
/*  One self-contained page: every value is escaped here, the only     */
/*  script carries the request's nonce, and the page loads nothing     */
/*  from anywhere else (the route's CSP says so). Its forms post JSON  */
/*  to /api/portal/<token>.                                            */
/* ------------------------------------------------------------------ */

const PILL: Record<string, string> = { Paid: "ok", Due: "blue", Overdue: "bad", Sent: "blue", Accepted: "ok", Declined: "", Expired: "" };
const STATUS_TXT: Record<string, string> = { Sent: "Waiting for you", Accepted: "Accepted", Declined: "Declined", Expired: "Expired" };

export function portalPage(v: PortalView, token: string, nonce: string): string {
  const base = `/portal/${token}`;
  const hello = v.contact || v.client;
  const waiting = v.proposals.filter((p) => p.status === "Sent");
  const unpaid = v.invoices.filter((x) => x.state !== "Paid");
  const late = unpaid.filter((x) => x.state === "Overdue");

  const tiles = [
    unpaid.length
      ? `<div class="tile"><b class="${late.length ? "bad" : ""}">${esc(rand(v.owed))}</b><span>${late.length ? `to pay, ${late.length} overdue` : "to pay"}</span></div>`
      : v.invoices.length
        ? `<div class="tile"><b class="ok">Paid up</b><span>nothing to pay right now</span></div>`
        : "",
    v.work ? `<div class="tile"><b>${v.work.pct}%</b><span>of the project done</span></div>` : "",
    waiting.length ? `<div class="tile"><b>${waiting.length}</b><span>proposal${waiting.length === 1 ? "" : "s"} waiting for you</span></div>` : "",
  ].join("");

  const work = v.work
    ? `<section class="card"><h2>Your project</h2>
      <p class="muted">${esc(v.work.name)}</p>
      <div class="bar" role="progressbar" aria-valuenow="${v.work.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Project progress"><i style="width:${v.work.pct}%"></i></div>
      <p class="muted">${v.work.done} of ${v.work.total} steps done</p>
      ${v.work.next.length ? `<h3>Coming up</h3><ul class="steps">${v.work.next.map((n) => `<li><span>${esc(n.title)}${n.doing ? ' <span class="pill blue">in progress</span>' : ""}</span>${n.due ? `<small>${esc(longDate(n.due))}</small>` : ""}</li>`).join("")}</ul>` : v.work.total ? `<p>Every step is done.</p>` : ""}
    </section>`
    : "";

  const invoices = v.invoices.length
    ? `<section class="card"><h2>Invoices</h2>
      <div class="scroll"><table><thead><tr><th>Invoice</th><th>Issued</th><th>Due</th><th class="num">Amount</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead><tbody>
      ${v.invoices
        .map(
          (x) => `<tr><td data-l="Invoice"><b>${esc(x.number)}</b>${x.monthly ? '<br><small class="muted">Monthly</small>' : ""}</td><td data-l="Issued">${esc(longDate(x.issued))}</td><td data-l="Due">${x.state === "Paid" ? `Paid ${esc(longDate(x.paidAt))}` : esc(longDate(x.due))}</td><td data-l="Amount" class="num">${esc(rand(x.amount))}</td><td data-l="Status"><span class="pill ${PILL[x.state]}">${x.state}</span></td>
          <td class="acts"><a class="btn" href="${base}/invoice/${encodeURIComponent(x.id)}" target="_blank" rel="noopener">View</a>${x.payLink ? `<a class="btn pri" href="${esc(x.payLink)}" target="_blank" rel="noopener noreferrer">Pay online</a>` : ""}</td></tr>`
        )
        .join("")}
      </tbody></table></div>
      ${v.bank ? `<div class="pay"><h3>How to pay by EFT</h3><dl><dt>Bank</dt><dd>${esc(v.bank.bank)}</dd><dt>Account holder</dt><dd>${esc(v.bank.holder)}</dd><dt>Account number</dt><dd>${esc(v.bank.account)}</dd><dt>Branch code</dt><dd>${esc(v.bank.branch)}</dd>${v.bank.accType ? `<dt>Account type</dt><dd>${esc(v.bank.accType)}</dd>` : ""}</dl><p class="muted">Use the invoice number as the reference.</p></div>` : ""}
    </section>`
    : "";

  const proposals = v.proposals.length
    ? `<section class="card"><h2>Proposals</h2>${v.proposals
        .map(
          (p) => `<article class="prop"><header><div><b>Proposal of ${esc(longDate(p.date))}</b>${p.status === "Sent" && p.validUntil ? `<small class="muted">Valid until ${esc(longDate(p.validUntil))}</small>` : ""}</div><span class="pill ${PILL[p.status]}">${STATUS_TXT[p.status]}</span></header>
          <table class="lines"><tbody>${p.lines.map((l) => `<tr><td>${esc(l.name)}</td><td class="num">${esc(rand(l.amount))}${l.monthly ? " a month" : ""}</td></tr>`).join("")}</tbody>
          <tfoot><tr><th>Once-off</th><th class="num">${esc(rand(p.once))}</th></tr>${p.monthly ? `<tr><th>Every month</th><th class="num">${esc(rand(p.monthly))}</th></tr>` : ""}</tfoot></table>
          ${
            p.status === "Sent"
              ? `<form class="accept" data-proposal="${esc(p.id)}"><label>Your full name<input name="name" autocomplete="name" maxlength="80" required></label>
                <label class="chk"><input type="checkbox" name="agree" required> <span>I accept this proposal and its prices.</span></label>
                <button class="btn pri" type="submit">Accept the proposal</button><p class="msg" role="status"></p></form>`
              : p.status === "Expired"
                ? `<p class="muted">This proposal has expired. Send us a message below and we will update it.</p>`
                : ""
          }</article>`
        )
        .join("")}</section>`
    : "";

  const soon = `<section class="card soon"><h2>Files and documents <span class="pill">Coming soon</span></h2><p class="muted">Your designs, contracts and other files will be here to download.</p></section>
    <section class="card soon"><h2>Sign online <span class="pill">Coming soon</span></h2><p class="muted">Sign agreements here without printing them.</p></section>`;

  const contact = [v.owner ? `<p><b>${esc(v.owner)}</b> looks after your account.</p>` : "", v.company.email ? `<p><a href="mailto:${esc(v.company.email)}">${esc(v.company.email)}</a></p>` : "", v.company.phone ? `<p><a href="tel:${esc(v.company.phone.replace(/[^\d+]/g, ""))}">${esc(v.company.phone)}</a></p>` : ""].join("");

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>${esc(v.client)} | ${esc(v.company.name)}</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--ink:#111418;--ink2:#5b6470;--line:#e3e6ea;--pri:#0b5fcc;--ok:#167a3e;--okbg:#e4f4ea;--bad:#b42318;--badbg:#fdecea;--blue:#0b5fcc;--bluebg:#e6effb}
@media (prefers-color-scheme:dark){:root{--bg:#0b0d10;--card:#14171b;--ink:#eef1f4;--ink2:#9aa4af;--line:#262b31;--pri:#338ced;--ok:#4cc27a;--okbg:#12301f;--bad:#ff6b5e;--badbg:#3a1714;--blue:#6aa8f5;--bluebg:#13253d}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:920px;margin:0 auto;padding:28px 18px 60px}
header.top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:18px}
header.top h1{margin:4px 0 0;font-size:26px;letter-spacing:-.01em}.eyebrow{font-size:13px;color:var(--ink2);text-transform:uppercase;letter-spacing:.06em}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:0 0 14px}
.tile,.card{background:var(--card);border:1px solid var(--line);border-radius:14px}.tile{padding:16px 18px}.tile b{display:block;font-size:24px;font-weight:600}.tile span{color:var(--ink2);font-size:13px}
.card{padding:20px;margin:0 0 14px}.card h2{margin:0 0 8px;font-size:18px;display:flex;align-items:center;gap:8px}.card h3{font-size:14px;margin:16px 0 6px}
.muted{color:var(--ink2)}small{font-size:13px}.ok{color:var(--ok)}.bad{color:var(--bad)}
.bar{height:10px;border-radius:99px;background:var(--line);overflow:hidden;margin:10px 0 6px}.bar i{display:block;height:100%;background:var(--pri);border-radius:99px}
.steps{list-style:none;margin:0;padding:0}.steps li{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--line)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px 8px;border-top:1px solid var(--line);vertical-align:top}thead th{border-top:0;font-size:12px;color:var(--ink2);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
.num{text-align:right;white-space:nowrap}.acts{text-align:right;white-space:nowrap}.acts .btn+.btn{margin-left:6px}
.pill{display:inline-block;font-size:12px;font-weight:600;padding:2px 9px;border-radius:99px;background:var(--line);color:var(--ink2)}.pill.ok{background:var(--okbg);color:var(--ok)}.pill.bad{background:var(--badbg);color:var(--bad)}.pill.blue{background:var(--bluebg);color:var(--blue)}
.btn{display:inline-block;font:inherit;font-size:14px;font-weight:600;padding:7px 14px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none;cursor:pointer}.btn.pri{background:var(--pri);border-color:var(--pri);color:#fff}.btn:disabled{opacity:.6;cursor:default}
.btn:focus-visible,input:focus-visible,textarea:focus-visible,a:focus-visible{outline:2px solid var(--pri);outline-offset:2px}
.pay{margin-top:14px;padding:14px 16px;border-radius:10px;background:var(--bg)}.pay h3{margin-top:0}dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:0}dt{color:var(--ink2)}dd{margin:0;font-weight:600}
.prop{border-top:1px solid var(--line);padding:14px 0 4px}.prop:first-of-type{border-top:0;padding-top:4px}.prop header{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.prop header small{display:block}
.lines{margin:10px 0}.lines td,.lines th{padding:7px 0}.lines tfoot th{font-size:15px}
form{display:grid;gap:10px;margin-top:10px}label{display:grid;gap:4px;font-size:14px;font-weight:600}input,textarea{font:inherit;padding:9px 11px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--ink)}textarea{min-height:110px;resize:vertical}
label.chk{display:flex;gap:8px;align-items:flex-start;font-weight:400}label.chk input{margin-top:4px}form .btn{justify-self:start}.msg{margin:0;font-size:14px}.msg.err{color:var(--bad)}.msg.done{color:var(--ok)}
.soon{opacity:.85}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}.grid2 .card{margin:0}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}footer{margin-top:24px;color:var(--ink2);font-size:13px}
@media (max-width:640px){.grid2{grid-template-columns:1fr}thead{display:none}tr{display:grid;grid-template-columns:1fr 1fr;padding:8px 0;border-top:1px solid var(--line)}td{border:0;padding:4px 0}td[data-l]::before{content:attr(data-l);display:block;font-size:12px;color:var(--ink2)}.num,.acts{text-align:left}.acts{grid-column:1/-1}.lines tr{display:table-row}.lines td,.lines th{border-top:1px solid var(--line);padding:7px 0}.lines .num{text-align:right}}
</style></head><body><main class="wrap">
<header class="top"><div><div class="eyebrow">${esc(v.company.name)} client portal</div><h1>Hello ${esc(hello)}</h1><p class="muted" style="margin:4px 0 0">Everything for ${esc(v.client)} in one place.</p></div></header>
${tiles ? `<div class="tiles">${tiles}</div>` : ""}
${work}${proposals}${invoices}
<section class="card"><h2>Message us</h2><p class="muted">Questions, changes or anything else: it goes straight to the team.</p>
<form id="msgForm"><label>Your name<input name="name" autocomplete="name" maxlength="80" required></label><label>Message<textarea name="message" maxlength="2000" required></textarea></label><input type="text" name="website" tabindex="-1" autocomplete="off" class="sr" aria-hidden="true"><button class="btn pri" type="submit">Send</button><p class="msg" role="status"></p></form></section>
<div class="grid2">${soon}</div>
<section class="card" style="margin-top:14px"><h2>Contact</h2>${contact || `<p class="muted">Reply to any email from ${esc(v.company.name)}.</p>`}</section>
<footer>This page is private to ${esc(v.client)}: please do not share the link.</footer>
</main>
<script nonce="${nonce}">
(()=>{const api=${JSON.stringify(`/api/portal/${token}`)};
async function post(body){const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});let j={};try{j=await r.json()}catch(e){}if(!r.ok)throw new Error(j.error||'Something went wrong. Please try again.');return j}
function wire(form,make,after){const msg=form.querySelector('.msg'),btn=form.querySelector('button');form.addEventListener('submit',async e=>{e.preventDefault();btn.disabled=true;msg.className='msg';msg.textContent='Sending…';
 try{const j=await post(make(new FormData(form)));msg.className='msg done';msg.textContent=j.message||'Done.';after&&after(form)}catch(x){msg.className='msg err';msg.textContent=x.message;btn.disabled=false}})}
const m=document.getElementById('msgForm');wire(m,f=>({action:'message',name:f.get('name'),message:f.get('message'),website:f.get('website')}),f=>{f.querySelector('textarea').value='';f.querySelector('button').disabled=false});
document.querySelectorAll('form.accept').forEach(f=>wire(f,d=>({action:'accept',proposal:f.dataset.proposal,name:d.get('name'),agree:d.get('agree')==='on'}),()=>setTimeout(()=>location.reload(),1600)));
})();
</script></body></html>`;
}

export const portalGone = () =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Link not working</title>
<style>:root{color-scheme:light dark}body{margin:0;font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}main{max-width:440px}</style></head>
<body><main><h1>This link is not working</h1><p>It may have expired or been replaced with a new one. Ask the person who sent it for a fresh link.</p></main></body></html>`;
