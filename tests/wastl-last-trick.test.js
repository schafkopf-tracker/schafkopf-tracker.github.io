/* Stammtisch 7.30: Letzten Stich jederzeit ansehen und Lernhilfe ohne
 * Ueberlagerung der Handkarten. Node builtins, keine Fremdmodule.
 */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const E=require('../wastl-engine.js');
const B=require('../wastl-bots.js');
const Coach=require('../wastl-coach.js');
const Last=require('../wastl-last-trick.js');
const example={leaderSeat:'vh',cards:['eichel-7','eichel-10','herz-9','eichel-A'],
 winnerSeat:'hh',eyes:21};
function fixture(phase='trickDone',withTrick=true){
 const g=B.create({mySeat:'g',random:()=>.28});
 Object.assign(g,{phase,type:'rufspiel',trumpSuit:'herz',calledSuit:'eichel',
  declarerSeat:'vh',leaderSeat:'hh',turn:'hh',current:[],tricks:withTrick?[{...example,cards:[...example.cards]}]:[]});
 g.lastTrick=withTrick?g.tricks[0]:null;
 return g;
}
test('Vor dem ersten Stich gibt es keine erfundenen Karten im Popup',()=>{
 assert.equal(Last.inspect(fixture('playing',false)),null);
 assert.equal(Last.inspect(null),null);
 assert.equal(Last.inspect({tricks:[],lastTrick:example}),null);
});
test('Vier sichtbare Karten werden in der tatsächlichen Spielreihenfolge rekonstruiert',()=>{
 const g=fixture(),t=Last.inspect(g);
 assert.equal(t.number,1);
 assert.deepEqual(t.cards.map(x=>x.seat),['vh','mh','hh','g']);
 assert.deepEqual(t.cards.map(x=>x.card),example.cards);
 assert.equal(t.winnerSeat,'hh');
 assert.equal(t.eyes,21);
 assert.equal(t.cards.filter(x=>x.winner).length,1);
 assert.equal(t.cards.find(x=>x.winner).card,'herz-9');
});
test('Der letzte abgeschlossene Stich bleibt beim nächsten Anspiel abrufbar',()=>{
 const g=fixture('playing');
 g.current=[{seat:'hh',card:'gras-7'}];
 g.hands={vh:['gras-8'],mh:['gras-9'],hh:['gras-10'],g:['schell-A']};
 const t=Last.inspect(g);
 assert.equal(t.number,1);
 assert.deepEqual(t.cards.map(x=>x.card),example.cards);
 assert.ok(!t.cards.some(x=>x.card==='gras-7'));
 assert.ok(!Object.hasOwn(t,'hands'));
});
test('Bei mehreren Stichen wird nur der neueste verwendet',()=>{
 const g=fixture();
 g.tricks.push({leaderSeat:'hh',cards:['gras-7','gras-A','gras-10','gras-K'],
  winnerSeat:'g',eyes:25});
 g.lastTrick=g.tricks[0]; // Ein alter, nicht aktualisierter Kompatibilitaetswert.
 const t=Last.inspect(g);
 assert.equal(t.number,2);
 assert.equal(t.cards[0].seat,'hh');
 assert.equal(t.cards[0].card,'gras-7');
 assert.equal(t.winnerSeat,E.nextSeat('hh',E.winnerIndex(g.tricks[1].cards,g)));
 assert.equal(t.eyes,E.trickEyes(g.tricks[1].cards));
});
test('Manipulierte Augen und Gewinner im gespeicherten Stich werden nach Regeln geprüft',()=>{
 const g=fixture();
 g.tricks[0].eyes=999;
 g.tricks[0].winnerSeat='vh';
 const t=Last.inspect(g);
 assert.equal(t.eyes,21);
 assert.equal(t.winnerSeat,'hh');
});
test('Unvollständige und fehlerhafte alte Stichdaten werden nicht als Popup ausgegeben',()=>{
 const g=fixture();
 g.tricks=[{leaderSeat:'vh',cards:['eichel-7','gras-A']}];
 assert.equal(Last.inspect(g),null);
 g.tricks=[{leaderSeat:'vh',cards:['eichel-7','eichel-10','unbekannt','eichel-A']}];
 assert.equal(Last.inspect(g),null);
});
test('Verborgene gegnerische Karten haben keinen Einfluss auf die Stichanzeige',()=>{
 const g=fixture(),snapshot=Last.inspect(g);
 g.hands.vh=['eichel-7'];g.initialHands.hh=['gras-A'];
 g.partnerSeat='g';
 assert.deepEqual(Last.inspect(g),snapshot);
});
function interfaceFixture(phase='trickDone',withTrick=true,coach='beginner'){
 const g=fixture(phase,withTrick);
 const storage=new Map([
  ['schafkopf-botspiel-v1',JSON.stringify(g)],
  ['schafkopf-botoptionen-v1',JSON.stringify({coach,knock:true,shot:false})]
 ]);
 const handlers={},timers=[],cancelled=[];
 const localStorage={
  getItem:key=>storage.get(key)||null,
  setItem:(key,val)=>storage.set(key,String(val)),
  removeItem:key=>storage.delete(key)
 };
 const document={addEventListener:(key,handler)=>{handlers[key]=handler;},querySelector:()=>null};
 const window={
  WastlBots:B,WastlEngine:E,WastlCoach:Coach,WastlLastTrick:Last,
  WastlBotBank:{money:()=> '10,00 €',
   load:()=>({balances:{you:0,resi:0,sepp:0,xaver:0}})},
  WastlBotCoins:{tokens:()=>'',bowl:()=>''},
  render:()=>{}
 };
 const context={window,document,localStorage,tab:'bots',stitch:{archive:[]},
  setTimeout:(fn,delay)=>{timers.push({fn,delay});return timers.length;},
  clearTimeout:id=>cancelled.push(id),console};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../wastl-bots-ui.js'),'utf8'),context,
  {filename:'wastl-bots-ui.js'});
 let html='';
 function render(){html=window.WastlBotsUI.render();return html;}
 window.render=render;
 function press(attribute){
  const button={hasAttribute:key=>key===attribute,dataset:{}};
  const ev={target:{closest:()=>button},preventDefault(){}};
  handlers.click(ev);
  return html;
 }
 return {render,press,getHtml:()=>html,timers,cancelled,window,handlers};
}
test('Neue feste Hilfeleiste liegt VOR dem Spieltisch und ist immer bedienbar',()=>{
 const ui=interfaceFixture('playing',false,'beginner');
 const html=ui.render();
 assert.ok(html.indexOf('bots-quick-actions')<html.indexOf('bots-scene'));
 assert.match(html,/data-bots-coach-open/);
 assert.match(html,/data-bots-last-trick-open/);
 assert.ok(!html.includes('bots-coach-overlay'));
 assert.ok(!html.includes('bots-coach-panel')); // keine unerwuenschte fuenfte Grid-Zeile
});
test('Trainerhilfe öffnet über den Karten als eigenständiges, schließbares Dialogfenster',()=>{
 const ui=interfaceFixture('playing',false,'beginner');
 ui.render();
 const html=ui.press('data-bots-coach-open');
 assert.match(html,/bots-coach-overlay/);
 assert.match(html,/bots-dialog-card bots-coach-dialog/);
 assert.match(html,/aria-modal="true"/);
 assert.match(html,/data-bots-coach-close/);
 assert.match(html,/Wastl trainiert mit dir/);
 assert.ok(html.indexOf('bots-coach-overlay')>html.indexOf('bots-tally'));
 const closed=ui.press('data-bots-coach-close');
 assert.ok(!closed.includes('bots-coach-overlay'));
});
test('Letzter Stich ist auch im freien Spiel erreichbar, mit allen 4 Karten',()=>{
 const ui=interfaceFixture('trickDone',true,'free');
 ui.render();
 let html=ui.press('data-bots-last-trick-open');
 assert.match(html,/bots-last-trick-overlay/);
 assert.match(html,/Letzter Stich · Nr. 1/);
 assert.equal((html.match(/class="bots-trick-card(?: bots-trick-card-winning)?\s*"/g)||[]).length,4);
 assert.match(html,/cards\/herz-9\.webp/);
 assert.match(html,/21 Augen im Stich/);
 assert.match(html,/🏆 Stichgewinner/);
 html=ui.press('data-bots-last-trick-close');
 assert.ok(!html.includes('bots-last-trick-overlay'));
});
test('Bei noch keinem Stich erscheint eine hilfreiche Nachricht statt leerer Karten',()=>{
 const ui=interfaceFixture('playing',false,'free');
 ui.render();
 const html=ui.press('data-bots-last-trick-open');
 assert.match(html,/noch kein Stich vollständig gespielt/);
 assert.ok(!html.includes('bots-trick-grid'));
});
test('Automatische Züge pausieren beim Lesen und werden nach Schließen fortgesetzt',()=>{
 const ui=interfaceFixture('trickDone',true,'beginner');
 ui.render();
 assert.equal(ui.timers.length,1,'Stich wird regulär weitergeführt');
 ui.press('data-bots-last-trick-open');
 assert.equal(ui.cancelled.length,1,'Der vorherige Timer wird gestoppt');
 assert.equal(ui.timers.length,1,'Während des Dialogs läuft kein Bot-Timer');
 ui.render();
 assert.equal(ui.timers.length,1);
 ui.press('data-bots-last-trick-close');
 assert.equal(ui.timers.length,2,'Nach dem Schließen wird neu geplant');
});
test('Escape schließt das Popup und setzt die Runde fort',()=>{
 const ui=interfaceFixture('trickDone',true,'free');
 ui.render();
 ui.press('data-bots-last-trick-open');
 ui.handlers.keydown({key:'Escape',preventDefault(){}});
 assert.ok(!ui.getHtml().includes('bots-last-trick-overlay'));
 assert.equal(ui.timers.length,2);
});
test('Holztisch reicht wieder bis zum Guthaben, Handkarten schweben darüber',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../wastl-coach.css'),'utf8');
 assert.match(css,/grid-template-rows:var\(--bots-hud-height\) var\(--bots-quick-height\) minmax\(0,1fr\) var\(--bots-tally-height\)/);
 assert.match(css,/bots-page:not\(\.bots-page-start\)>.bots-scene\{grid-row:3\}/);
 assert.match(css,/bots-page:not\(\.bots-page-start\)>.bots-tally\{grid-row:4\}/);
 assert.match(css,/bots-page:not\(\.bots-page-start\)>.bots-hand\{[\s\S]*?position:absolute;[\s\S]*?bottom:var\(--bots-tally-height\);[\s\S]*?grid-row:auto;[\s\S]*?background:transparent;/);
 assert.ok(!css.includes('grid-row:5'));
 assert.ok(!css.includes('var(--bots-hand-height) var(--bots-tally-height)'));
 assert.match(css,/\.bots-dialog-overlay\{[\s\S]*position:fixed;inset:0;z-index:250/);
 assert.match(css,/\.bots-trick-grid\{display:grid;grid-template-columns:repeat\(4/);
});
test('Offline-Dateien und Schafkopf-Regelkern bleiben integriert',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
 assert.ok(html.indexOf('src="./wastl-last-trick.js"')<html.indexOf('src="./wastl-bots-ui.js"'));
 assert.ok(sw.includes('"./wastl-last-trick.js"'));
 assert.equal(B.create({mySeat:'g'}).version,9);
 assert.equal(Last.VERSION,'1.0.0');
});
