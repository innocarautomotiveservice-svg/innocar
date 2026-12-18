/* Puente entre la app web INNOCAR y Android (solo se usa dentro del APK). */
(function(){
  var A = window.InnocarAndroid;
  if (!A) return;
  var HOST = location.host;

  function abs(u){ try { return new URL(u, location.href).href; } catch(e){ return String(u); } }
  function externo(u){ try { return new URL(u, location.href).host !== HOST; } catch(e){ return false; } }

  // Enlaces externos (WhatsApp, patenteschile.cl): se abren en su app/navegador
  var fakeWin = { closed:false, close:function(){}, focus:function(){}, blur:function(){} };
  window.open = function(u){ if (u) A.openExternal(abs(u)); return fakeWin; };

  // Vibración: la hace Android (el navegador interno no siempre vibra)
  if (A.vibrar) navigator.vibrate = function(p){ try { A.vibrar(JSON.stringify(Array.isArray(p) ? p : [p || 0])); } catch(e){} return true; };

  // Imprimir / Guardar PDF: usa el sistema de impresión de Android
  window.print = function(){
    try { window.dispatchEvent(new Event('beforeprint')); } catch(e){}
    A.print(document.title || 'INNOCAR');
  };

  // Compartir: menú de compartir de Android
  navigator.share = function(d){
    d = d || {};
    var t = [d.text, d.url].filter(Boolean).join('\n');
    A.share(d.title || '', t);
    return Promise.resolve();
  };
  navigator.canShare = function(){ return true; };

  // Descargas (respaldo .json): Android pregunta dónde guardar (Descargas, Drive, etc.)
  function guardar(href, nombre){
    fetch(href).then(function(r){ return r.blob(); }).then(function(b){
      var fr = new FileReader();
      fr.onload = function(){
        var s = String(fr.result), i = s.indexOf(',');
        A.saveFile(nombre, b.type || 'application/octet-stream', s.slice(i + 1));
      };
      fr.readAsDataURL(b);
    }).catch(function(){ A.toast('No se pudo preparar el archivo'); });
  }
  function manejar(a){
    if (!a || !a.href) return false;
    if (a.hasAttribute('download') && /^(blob|data):/.test(a.href)) {
      guardar(a.href, a.getAttribute('download') || 'archivo'); return true;
    }
    if (/^(https?|whatsapp|tel|mailto|intent):/i.test(a.href) && externo(a.href)) {
      A.openExternal(a.href); return true;
    }
    return false;
  }
  var clickOrig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){ if (!manejar(this)) return clickOrig.call(this); };
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (a && manejar(a)) e.preventDefault();
  }, true);
})();
