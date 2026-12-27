/* Leitura da nota com conferência: lê a foto mais de uma vez, com preparos diferentes, e só devolve o valor total
   quando ele foi confirmado (outra leitura, a linha do pagamento ou a soma dos itens). Sem certeza, o valor volta vazio.
   Arquivo igual nos apps de reembolso (UAI, César, Victor e Beto). A leitura dos itens veio do Despesas Casa Diretoria. */
"use strict";
const NotaLeitura=(()=>{
/* Trocas comuns da leitura dentro de valores: "38,4]" → "38,41", "18,/5" → "18,75", "3/,90" → "37,90" (datas e CNPJ não são tocados) */
function arrumarValores(t){return String(t||"")
  .replace(/(\d)\/(?=[.,]\d{2}(?!\d))/g,"$17").replace(/(\d[.,])\/(?=\d(?!\d))/g,"$17").replace(/(\d[.,]\d)\/(?![\d\w])/g,"$17")
  .replace(/(\d[.,]\d)[\]|Il!](?![\w,.])/g,"$11").replace(/(\d[.,]\d{2})\](?!\w)/g,"$1")}

/* ---------- Itens da nota (para conferir a soma) ---------- */
// Quantidade: "5,000" "5.0000" "1,5" "10" → número (ponto ou vírgula como decimal; "1.234,5" padrão BR)
function parseQtd(s){s=String(s||"").trim().replace(/\s/g,"");if(!s)return NaN;
  if(s.includes(",")&&s.includes("."))s=s.replace(/\./g,"").replace(",",".");else s=s.replace(",",".");return parseFloat(s)}
// Valor em R$: "1.229,16" "349,5" "349.50" "22.99"
function parseValor(s){s=String(s||"").trim().replace(/[R$\s]/g,"");if(!s)return NaN;
  if(s.includes(",")){s=s.replace(/\./g,"").replace(",",".");return parseFloat(s)}
  if(/\.\d{3}$/.test(s)&&!/\.\d{1,2}$/.test(s))return parseFloat(s.replace(/\./g,"")); // 1.229 → 1229
  return parseFloat(s)}
const r2=n=>Math.round((+n||0)*100)/100;
const fixNum=t=>String(t).replace(/[Oo]/g,"0").replace(/[Il|tíià]/g,"1").replace(/S/g,"5").replace(/B/g,"8");
// qtd  unidade  [x]  unitário  [=]  total   (OCR troca o "x" por E, À, Y, %; o "1" por |, t, à)
const ITEM_RE=/(?:^|\s)([0-9OoIl|tíià]{1,4}(?:[.,][0-9OoIl|]{1,4})?)\s*([A-Za-z]{1,4}6?)\.?\s*(?:[xX×*EÀAYK%][xXY]?\s*)?([0-9OoIl|]{1,6}[.,][0-9OoIl|]{2,3})\s*[=:\-—]?\s*(?:R\$\s*)?([0-9OoIl|]{1,3}(?:[.\s][0-9]{3})*[.,]\s?[0-9OoIl|]{1,2})\s*(?:[A-Z]{0,2}\d{0,2}\*?)?\s*\|?\s*$/;
const pareceCodigo=w=>(w.length>=8&&((w.match(/[0-9OoCDQUIl|$?\/"':.,SsBZ]/g)||[]).length/w.length)>=0.55)||(/^[A-Z0-9\/.\-?$]+$/i.test(w)&&(w.match(/\d/g)||[]).length>=3&&!/(ML|KG|G|L|LT|UN|CM|MM)$/i.test(w));
function limparDesc(s){s=String(s||"").trim().replace(/^\d{1,3}\s+/,"");for(let k=0;k<2;k++){const ws=s.split(" ");if(ws.length>=2&&pareceCodigo(ws[0]))s=ws.slice(1).join(" ")}return String(s||"").replace(/^\s*\d{1,3}\s+/,"").replace(/^\s*[0-9OoIl|]{4,14}\s+/,"").replace(/^\s*\d{1,3}\s+/,"").replace(/[|_~^`´"“”«»{}\[\]<>]+/g," ").replace(/\s+/g," ").trim()}
// "ITEM CANCELADO: 001 VALOR: 18,75" / "CANCELAMENTO DO ITEM 001": o item saiu da compra
const CANC_RE=/[il1|t]t?em\w*.{0,4}cancel|cancel\w*.{0,6}[il1|t]?tem\b/i;
const seqItem=l=>{const m=String(l||"").match(/^\W{0,3}([0-9Oo]{3})\s/);return m?+m[1].replace(/o/gi,"0"):0};
function difUmDigito(a,b){a=a.toFixed(2);b=b.toFixed(2);if(a===b)return false;if(a.length===b.length)return [...a].filter((c,i)=>c!==b[i]).length===1;
  if(a.length!==b.length+1)return false;for(let i=0;i<a.length;i++)if(a.slice(0,i)+a.slice(i+1)===b)return true;return false}
function parseItensTexto(raw){
  let cancelados=0;
  const lines=arrumarValores(raw).split(/\r?\n/).map(l=>l.replace(/\s+/g," ").trim()).filter(Boolean);
  const itens=[];let desconto=0;
  for(let i=0;i<lines.length;i++){
    const l=lines[i];
    if(itens.length&&/qtd\.?\s*total|total\s*bruto|valor\s*(total|a\s*pagar)|^total\b|forma\s*(de\s*)?pag/i.test(l))break;
    if(CANC_RE.test(l)){
      const c=l.match(/(?:cancel\w*|tem)\W+([0-9Oo]{1,3})(?![\w,.])/i),n=c?+c[1].replace(/o/gi,"0"):0,vs=l.match(/\d{1,6}[.,]\d{2}(?!\d)/g),v=vs?parseValor(vs[vs.length-1]):NaN;
      let k=n?itens.findIndex(x=>x.seq===n):-1;
      // sem o número legível: é o item logo acima, se o valor não desmentir
      if(k<0&&itens.length){const u=itens.length-1;if(!(n&&itens[u].seq)&&(isFinite(v)?Math.abs(itens[u].total-v)<0.011:itens[u].linha===i-1))k=u}
      if(k>=0)itens.splice(k,1);cancelados++;continue}
    const m=l.match(ITEM_RE);if(!m)continue;
    let seq=seqItem(l);
    let desc=limparDesc(l.slice(0,m.index));
    if((desc.match(/[A-Za-zÀ-ú]/g)||[]).length<3&&i>0&&!ITEM_RE.test(lines[i-1])){desc=limparDesc(lines[i-1]+" "+desc);seq=seqItem(lines[i-1])}
    const qtd=parseQtd(fixNum(m[1])),vunit=parseValor(fixNum(m[3]));let total=parseValor(fixNum(m[4]).replace(/\s/g,""));
    if(/[.,]\d$/.test(m[4].trim())&&isFinite(qtd*vunit))total=Math.round(qtd*vunit*100)/100;
    if(!isFinite(total)||!isFinite(qtd))continue;
    // item pesado (0,114 kg × 76,90): se só um algarismo do total difere da conta, foi leitura errada desse algarismo
    if(/[.,]\d{3}$/.test(fixNum(m[1]))&&qtd%1&&difUmDigito(total,r2(qtd*vunit)))total=r2(qtd*vunit);
    const conf=Math.abs(qtd*vunit-total)<=Math.max(0.021,total*0.005);
    itens.push({seq,linha:i,desc:desc||"(sem descrição)",cod:"",qtd,vunit:isFinite(vunit)?vunit:r2(total/qtd),total:r2(total),conferir:!conf||(desc.match(/[A-Za-zÀ-ú]/g)||[]).length<3});
  }
  for(const l of lines){const d=l.match(/desconto[s]?\b.*?(\d{1,3}(?:\.\d{3})*,\d{2})\s*$/i);if(d&&!ITEM_RE.test(l)){desconto=r2(parseValor(d[1]));break}}
  const qt=String(raw||"").match(/(?:[a-z]{0,2}t[dl]e?|quantidade)\.?\s*total\s*(?:de\s*)?[ií1l]te[nm]s\s*:?\s*([0-9oO]{1,3})(?![0-9]|[.,]\d)/i);
  for(const x of itens)delete x.linha;
  return {itens,desconto,cancelados,soma:r2(itens.reduce((s,i)=>s+i.total,0)),esperados:qt?+qt[1].replace(/o/gi,"0"):0,origem:"Foto (leitura)"};
}

/* ---------- Valor total ---------- */
const MONEY=/(\d{1,3}(?:[.\s]\d{3})*[,.]\s?\d{2})(?!\d)/g; // a leitura troca muito a vírgula por ponto
const ultimoValor=l=>{const ms=[...l.matchAll(MONEY)];return ms.length?r2(parseValor(ms[ms.length-1][1].replace(/\s/g,""))):NaN};
const TOTAL=[/valor\s*a\s*pagar/i,/valor\s*total/i,/(?<!sub\s*-?)total\s*(geral|a\s*pagar|r\$)/i,/^\W*total\b/i,/(?<!sub\s*-?)\btotal\b/i];
const NAO_TOTAL=/itens|[ií]te[nm]s?\b|qtd|qtde|tribut|imposto|desconto|acr[eé]sc|total\s*bruto/i;
const SERVICO=/^\W*(?:taxa\s*(?:de\s*)?)?(?:servi[cç]o|gorjeta|couvert|acr[eé]scimo|tip\b|service)/i;
/* Lê o texto e separa: total impresso, subtotal, valor pago menos o troco e taxa de serviço */
function valores(texto){
  const lines=arrumarValores(texto).split(/\r?\n/).map(l=>l.replace(/\s+/g," ").trim()).filter(Boolean),r={};
  const acha=res=>{for(const re of res)for(let i=0;i<lines.length;i++){const l=lines[i];if(!re.test(l)||NAO_TOTAL.test(l))continue;
    let v=ultimoValor(l);if(!(v>0)&&lines[i+1]&&!/[A-Za-z]{4}/.test(lines[i+1]))v=ultimoValor(lines[i+1]);if(v>0)return v}};
  r.total=acha(TOTAL);r.sub=acha([/sub\s*-?\s*total/i]);
  const pg=lines.filter(l=>/^\W*(dinheiro|cart[aã]o|pix\b|tef\b|d[eé]bito|cr[eé]dito|valor\s*(pago|recebido))/i.test(l)).map(ultimoValor).filter(v=>v>0);
  const tl=lines.find(l=>/^\W*troco\b/i.test(l)),tr=tl?ultimoValor(tl):0;
  if(pg.length===1&&isFinite(tr)&&pg[0]>tr)r.pago=r2(pg[0]-tr);
  const sv=lines.find(l=>SERVICO.test(l)&&ultimoValor(l)>0);r.servico=sv?ultimoValor(sv):0;
  return r;
}
/* Junta as leituras. Cada valor ganha pontos por: linha de total, linha do pagamento e soma dos itens. */
function escolherTotal(passes){
  const votos=new Map(); // valor → provas diferentes: a mesma linha no mesmo preparo da foto conta uma vez só, porque o erro se repete
  let prep="";const add=(v,tipo)=>{if(!(v>0))return;const k=r2(v),o=votos.get(k)||{linha:new Set(),pago:new Set(),soma:new Set()};o[tipo].add(tipo==="soma"?1:prep);votos.set(k,o)};
  const temTotal=passes.some(p=>p.val.total>0);
  for(const p of passes){prep=p.prep;add(temTotal?p.val.total:p.val.sub,"linha");add(p.val.pago,"pago");
    const it=p.itens;if(!it.itens.length||it.itens.some(i=>i.conferir)||(it.esperados&&it.esperados!==it.itens.length))continue;
    const s=r2(it.soma-(it.desconto||0)),todos=it.esperados===it.itens.length,extra=/servi[cç]o\s*[\d(:]|gorjeta|couvert|desconto/i.test(p.t||"");
    if(it.itens.length<2&&!todos)continue; // um item só pode ser pedaço da nota
    // restaurante: soma dos itens + serviço = total. Soma que só bate com o subtotal não vale como total.
    if(p.val.servico>0)add(s+p.val.servico,"soma");
    else if(!(temTotal&&passes.some(x=>x.val.sub>0&&Math.abs(x.val.sub-s)<0.011&&Math.abs(x.val.sub-(x.val.total||0))>0.011))){
      add(s,"soma");if(todos&&s>0&&(!extra||it.desconto))votos.get(s).qtd=1} // a quantidade de itens impressa também confere
  }
  const l=[...votos].map(([v,o])=>({v,o,p:o.linha.size+o.pago.size+o.soma.size+(o.qtd||0)})).filter(x=>x.o.linha.size||x.o.pago.size||x.o.qtd).sort((a,b)=>b.p-a.p),a=l[0],b=l[1];
  if(!a)return {v:0,certo:false};
  return {v:a.v,p:a.p,certo:a.p>=2&&(!b||a.p>b.p),folga:a.p-(b?b.p:0)};
}

/* ---------- Leituras ---------- */
function escalar(src,larg){const w=src.naturalWidth||src.width,h=src.naturalHeight||src.height,s=Math.min(4,larg/w,9000/h),c=document.createElement("canvas");c.width=Math.round(w*s);c.height=Math.round(h*s);c.getContext("2d").drawImage(src,0,0,c.width,c.height);return c} // suavização padrão: a "high" piorou a leitura nos testes
function votar(passes,k){const n=new Map();for(const p of passes){const v=p.cab[k];if(v)n.set(v,(n.get(v)||0)+1)}let b="",bv=0;for(const [v,c] of n)if(c>bv){bv=c;b=v}return b}
/* o: {recorte, qr, reconhecer(canvas,modo,i,n), analisar(texto), binarizar, cinza, vivo()} → {cab, texto, valorCerto} ou null se a nota foi descartada */
async function ler(img,o){
  const base=o.recorte||img,L=2000,realce=c=>{const T=window.DocScanner&&DocScanner._test;try{return T?T.enhance(c,"doc"):o.cinza(c)}catch(e){return o.cinza(c)}};
  // [nome do preparo, imagem, modo de página do Tesseract: 4 = coluna única, 3 = automático]
  const plano=[["pb",()=>o.binarizar(escalar(base,L)),"4"],["realce",()=>realce(escalar(base,L)),"3"],
    ...(o.recorte?[["inteira",()=>o.binarizar(escalar(img,L)),"4"]]:[]), // se o recorte automático errar, a foto inteira ainda é lida
    ["cinza",()=>o.cinza(escalar(base,L)),"4"],["pb",()=>o.binarizar(escalar(base,L)),"3"]];
  const passes=[];let tot={v:0,certo:false};
  for(let i=0;i<plano.length;i++){
    let t="";try{t=await o.reconhecer(plano[i][1](),plano[i][2],i,plano.length)}catch(e){if(!passes.length)throw e;console.warn(e);break}
    if(!o.vivo())return null;
    if(t.replace(/\s/g,"").length<30)continue;
    passes.push({prep:plano[i][0],t,cab:o.analisar(t),val:valores(t),itens:parseItensTexto(t)});
    tot=escolherTotal(passes);
    const temData=o.qr&&o.qr.dataIso||passes.some(p=>p.cab.data&&!p.cab._dataIncerta);
    if((o.qr&&o.qr.valor||tot.certo&&tot.folga>=2)&&(temData||i>=2))break;
  }
  const cab={};for(const k of ["estabelecimento","cnpj","hora","pagamento","moeda"])cab[k]=votar(passes,k);
  if(cab.moeda&&passes.filter(p=>p.cab.moeda===cab.moeda).length*2<=passes.length)cab.moeda=""; // um "£" perdido não muda a moeda
  const firmes=passes.filter(p=>p.cab.data&&!p.cab._dataIncerta);cab.data=votar(firmes.length?firmes:passes,"data");
  // data lida de um jeito só em várias leituras (ou de jeitos diferentes): pede conferência
  const iguais=firmes.filter(p=>p.cab.data===cab.data).length;cab._dataIncerta=!!cab.data&&(!iguais||passes.length>1&&(iguais<2||iguais<firmes.length));
  if(cab.data&&passes.length>=3&&iguais<2){cab.data="";cab.hora=""} // em 3 leituras ou mais só apareceu uma vez: fica vazia
  if(tot.certo)cab.valor=tot.v; // sem certeza, o campo fica vazio para digitar: melhor que um valor errado
  return {cab,passes,valorCerto:tot.certo,texto:passes.length?passes[0].t:""};
}
return {ler,valores,escolherTotal,parseItensTexto,arrumarValores};
})();
if(typeof module!=="undefined")module.exports=NotaLeitura;
