/* Nyheder: en gul kasse hen over siden, der skal læses, før den kan lukkes.
   Knappen bliver først aktiv, når der er gået lidt tid (afhængigt af tekstens længde), og man har
   rullet til bunden af teksten. Når den er lukket, huskes det på telefonen (localStorage 'nyheder-set'),
   så hver nyhed kun vises én gang. Tilføj en nyhed ved at lægge den øverst i NYHEDER med et nyt id. */
(function(){
  'use strict';
  var NYHEDER = [
    {id: 'sudoku-flere-felter-2026-12', sider: ['sudoku.html'], titel: '🧩 Nyt i Sudoku', html:
      '<p><strong>Vælg flere felter på én gang.</strong> Træk fingeren hen over felterne – eller slå <em>Vælg flere</em> til under pladen og tryk på dem en ad gangen (tryk igen for at fravælge).</p>' +
      '<p>Et tal eller en note sættes så i <strong>alle de valgte felter</strong> på én gang. Har de alle allerede tallet, fjernes det igen. <em>Slet</em> rydder dem alle, og <em>Fortryd</em> fortryder det hele i ét hug.</p>' +
      '<p><strong>Tydeligere noter.</strong> Når <em>Noter</em> er slået til, bliver knappen og tallene gule, og der står “Noter er slået til” over tallene.</p>' +
      '<p><strong>Blev du sidst i går?</strong> Blev du sidst på gårsdagens liste over dagens sudoku (og var I mindst to), kan du i dag trykke <em>Alle noter</em> øverst ved uret. Så får alle tomme felter de mulige tal skrevet ind som noter. Det koster det samme som et hint (60 sekunder).</p>' +
      '<p><strong>Klogere hint.</strong> Hintet bruger nu alle de kendte teknikker – fra skjulte tripler over X-wing, swordfish og XY-wing til kæder og tvangskæder – før det til sidst prøver sig frem.</p>' +
      '<p><strong>Lyst eller mørkt.</strong> Nederst på siden kan du vælge tema: automatisk, lyst eller mørkt.</p>'},
  ];
  var KEY = 'nyheder-set';
  function seen(){ try{ return JSON.parse(localStorage.getItem(KEY) || '[]'); }catch(e){ return []; } }
  function markSeen(id){ try{ var s = seen(); if(s.indexOf(id) < 0) s.push(id); localStorage.setItem(KEY, JSON.stringify(s)); }catch(e){} }
  var page = location.pathname.split('/').pop() || 'index.html';
  var item = null;
  for(var k = 0; k < NYHEDER.length; k++){ var n = NYHEDER[k]; if(n.sider.indexOf(page) >= 0 && seen().indexOf(n.id) < 0){ item = n; break; } }
  if(!item) return;
  function show(){
    var ov = document.createElement('div');
    ov.id = 'nyhedOv';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'nyhedTitel');
    ov.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px';
    var box = document.createElement('div');
    box.style.cssText = 'background:#fff4b8;color:#2b2100;border:3px solid #e5b800;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.45);width:100%;max-width:440px;max-height:86vh;display:flex;flex-direction:column;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif';
    box.innerHTML = '<div style="padding:16px 18px 6px"><div id="nyhedTitel" style="font-weight:800;font-size:1.25rem">' + item.titel + '</div></div>' +
      '<div id="nyhedTekst" style="padding:0 18px;overflow:auto;font-size:.95rem">' + item.html + '</div>' +
      '<div style="padding:12px 18px 16px;border-top:1px solid rgba(0,0,0,.12)"><button type="button" id="nyhedOk" disabled style="width:100%;min-height:48px;border-radius:12px;border:0;background:#8a6d00;color:#fff;font-weight:700;font-size:1rem;font-family:inherit;cursor:pointer;opacity:.5"></button></div>';
    ov.appendChild(box);
    document.body.appendChild(ov);
    var txt = document.getElementById('nyhedTekst'), btn = document.getElementById('nyhedOk');
    // Læsetid: ca. 1 sekund pr. 12 ord, mindst 6 og højst 20 sekunder
    var words = txt.textContent.split(/\s+/).length, left = Math.max(6, Math.min(20, Math.round(words / 12)));
    var scrolled = false;
    function atBottom(){ return txt.scrollHeight - txt.clientHeight - txt.scrollTop < 8; }
    function update(){
      if(atBottom()) scrolled = true;
      var ready = left <= 0 && scrolled;
      btn.disabled = !ready; btn.style.opacity = ready ? '1' : '.5';
      btn.textContent = ready ? 'Jeg har læst det' : left > 0 ? 'Læs nyheden … (' + left + ')' : 'Rul ned og læs resten';
    }
    txt.addEventListener('scroll', update);
    update();
    var t = setInterval(function(){ left--; update(); if(left <= 0) clearInterval(t); }, 1000);
    btn.addEventListener('click', function(){ if(btn.disabled) return; markSeen(item.id); ov.remove(); });
    btn.focus();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
