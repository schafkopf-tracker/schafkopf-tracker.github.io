/* Wastl letzter Stich – reine Ansicht aus bereits abgeschlossenen Stichen.
 * Keine verdeckten Handkarten oder zukünftigen Spielzüge.
 */
(function(root,factory){
 const node=typeof module==='object'&&module.exports;
 const E=node?require('./wastl-engine.js'):root.WastlEngine;
 const api=factory(E);
 if(node)module.exports=api;
 if(root)root.WastlLastTrick=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(E){
 'use strict';
 function inspect(g){
  const tricks=Array.isArray(g?.tricks)?g.tricks:[];
  const last=tricks.length?tricks[tricks.length-1]:null;
  if(!last||!Array.isArray(last.cards)||last.cards.length!==4||
     !E.SEATS.includes(last.leaderSeat)||last.cards.some(c=>!E.parse(c)))return null;
  const winnerIndex=E.winnerIndex(last.cards,g);
  const winnerSeat=E.nextSeat(last.leaderSeat,winnerIndex);
  const cards=last.cards.map((card,i)=>{
   const seat=E.nextSeat(last.leaderSeat,i);
   return {seat,card,order:i+1,winner:seat===winnerSeat};
  });
  return {number:tricks.length,cards,winnerSeat,eyes:E.trickEyes(last.cards),
   leadSeat:last.leaderSeat};
 }
 return Object.freeze({VERSION:'1.0.0',inspect});
});
