/* Lyst eller mørkt tema på alle sider. Indlæses øverst i <head>, så siden ikke blinker.
   Valget (auto, lys eller mørk) huskes på telefonen i localStorage under 'tema'. "Automatisk" følger
   telefonens eller computerens indstilling. Siderne har deres mørke farver under
   @media (prefers-color-scheme: dark) :root:not([data-theme="light"]) og :root[data-theme="dark"].
   Nederst på siden (i .foot eller <footer>) sættes en knap, der skifter mellem de tre. */
(function(){
  'use strict';
  var KEY = 'tema', ORDER = ['auto', 'light', 'dark'];
  var LABEL = {auto: '🌓 Tema: automatisk', light: '☀️ Tema: lyst', dark: '🌙 Tema: mørkt'};
  function get(){ try{ var v = localStorage.getItem(KEY); return ORDER.indexOf(v) >= 0 ? v : 'auto'; }catch(e){ return 'auto'; } }
  function apply(v){
    var root = document.documentElement;
    if(v === 'auto'){ root.removeAttribute('data-theme'); root.style.colorScheme = ''; }
    else{ root.setAttribute('data-theme', v); root.style.colorScheme = v; }
    var b = document.getElementById('temaBtn');
    if(b){ b.textContent = LABEL[v]; b.title = 'Skift tema (automatisk, lyst eller mørkt)'; }
  }
  apply(get());
  function set(v){ try{ localStorage.setItem(KEY, v); }catch(e){} apply(v); }
  // Skifter man i en anden fane, følger denne med
  window.addEventListener('storage', function(e){ if(e.key === KEY) apply(get()); });
  function addButton(){
    if(document.getElementById('temaBtn')) return;
    var host = document.querySelector('.foot') || document.querySelector('footer');
    if(!host) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'temaBtn';
    b.style.cssText = 'background:none;border:0;padding:4px 2px;margin:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer';
    b.addEventListener('click', function(){ var v = get(); set(ORDER[(ORDER.indexOf(v) + 1) % ORDER.length]); });
    var wrap = document.createElement('span');
    wrap.style.cssText = 'display:block;margin-top:6px';
    wrap.appendChild(b);
    host.appendChild(wrap);
    apply(get());
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton();
  window.Tema = {get: get, set: set};
})();
