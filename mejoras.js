/* ===== MEJORAS DE INTERFAZ INNOCAR v1 =====
   Capa separada: solo cambia cómo se ve y se navega la app, nunca los datos.
   Se vuelve a aplicar sola cada vez que la app redibuja una pantalla. */
(function () {
  if (window.MJ_DESACTIVADO) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var ICON = {
    pegar: '<path d="M9 4h6v3H9z"/><path d="M15 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5"/>',
    recepcion: '<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/><path d="M5 11h14"/>',
    revision: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/><path d="m8.5 11 1.8 1.8L13.8 9"/>',
    trabajo: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    orden: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 15h5M10 18h3"/>',
    ordenes: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M8 13h8"/>',
    mas: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    buscar: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
    prov: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.5"/><circle cx="17" cy="17.5" r="1.5"/>',
    inv: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    cli: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    veh: '<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/>',
    cfg: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><circle cx="12" cy="17.2" r=".6"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-1.9-1-1 .8a4 4 0 0 1-2.2-2.2l.8-1-1-1.9z"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[k] || '') + '</svg>'; }
  function clave(b) { var a = b.getAttribute('data-a') || ''; return a.indexOf('go:') === 0 ? a.slice(3) : a; }

  // Vibración corta al tocar botones principales (solo Android la soporta)
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.b,.bok,nav button,.mj-steps button,.mj-falta');
    if (b && navigator.vibrate) try { navigator.vibrate(12); } catch (x) {}
  }, true);

  function vistaActual() { var b = $('#nav button.on'); return b ? clave(b) : ''; }

  // 1) Encabezado ordenado
  function encabezado() {
    var t = $('#topr');
    if (!t || t.querySelector('.l1')) return;
    var partes = t.innerHTML.split(/<br\s*\/?>/i), a = (partes[0] || '').split(' · '), est = a.length > 1 ? a.pop() : '';
    var tmp = document.createElement('div'); tmp.innerHTML = est; var estTxt = tmp.textContent;
    var cls = /Pendiente/.test(estTxt) ? 'pend' : /Aprobado|Finalizada/.test(estTxt) ? 'okp' : 'proc';
    var corto = estTxt.replace('Pendiente de aprobación', 'Pendiente');
    var r2 = partes[1] || '', k2 = r2.lastIndexOf(' · '), l2 = k2 > 0 && /\$[\d.]+\s*$/.test(r2) ? '<span class="nm">' + r2.slice(0, k2) + '</span><b>' + r2.slice(k2 + 3).trim() + '</b>' : r2.replace(/(\$[\d.]+)\s*$/, '<b>$1</b>');
    t.innerHTML = '<span class="l1"><span>' + a.join(' · ').replace('Orden de Trabajo', 'OT').replace('Revisión Pre-compra', 'Revisión') + '</span>' + (corto ? '<span class="st ' + cls + '">' + tmp.innerHTML.replace(estTxt, corto) + '</span>' : '') + '</span><span class="l2">' + l2 + '</span>';
    t.setAttribute('data-total', (t.textContent.match(/\$[\d.]+\s*$/) || [''])[0].trim());
  }

  // 2) Íconos de línea en la barra inferior
  function barra() {
    $$('#nav button').forEach(function (b) {
      var i = b.querySelector('i'), k = clave(b);
      if (i && ICON[k] && !i.querySelector('svg')) i.innerHTML = svg(k);
    });
  }

  // 3) Indicador de pasos en las pantallas del flujo
  function pasos() {
    var botones = $$('#nav button').filter(function (b) { var k = clave(b); return k !== 'ordenes' && k !== 'mas'; });
    var actual = vistaActual(), idx = -1;
    botones.forEach(function (b, n) { if (clave(b) === actual) idx = n; });
    if (idx < 0) return;
    var vista = document.getElementById('v-' + actual);
    if (!vista) return;
    var firma = actual + '|' + botones.map(clave).join(',');
    var ex = vista.querySelector(':scope > .mj-steps');
    if (ex && ex.getAttribute('data-f') === firma) return;
    if (ex) ex.remove();
    var d = document.createElement('div');
    d.className = 'mj-steps'; d.setAttribute('data-f', firma);
    d.innerHTML = botones.map(function (b, n) {
      var txt = b.textContent.trim();
      return '<button type="button" data-ir="' + clave(b) + '" class="' + (n === idx ? 'on' : n < idx ? 'hecho' : '') + '"><b>' + (n + 1) + '</b>' + txt + '</button>';
    }).join('');
    vista.insertBefore(d, vista.firstChild);
  }
  document.addEventListener('click', function (e) {
    var s = e.target.closest && e.target.closest('[data-ir]');
    if (!s) return;
    var b = $('#nav button[data-a="go:' + s.getAttribute('data-ir') + '"]');
    if (b) { b.click(); window.scrollTo(0, 0); }
  });

  // 4) "Falta el cliente" como botón que lleva a Pegar
  function avisos() {
    $$('span.warn').forEach(function (w) {
      if (!/Falta el cliente/.test(w.textContent)) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'mj-falta'; b.setAttribute('data-ir', 'pegar');
      b.textContent = 'Falta el cliente · Ir a Pegar ›';
      w.replaceWith(b);
    });
  }

  // 5) Datos reconocidos vacíos: nota compacta
  function reconocidos() {
    var p = $('#parsed');
    if (!p) return;
    var ins = $$('.g2 input, .g2 select', p);
    if (!ins.length) return;
    if (!p.querySelector('.mj-nota')) {
      var n = document.createElement('div');
      n.className = 'mj-nota';
      n.textContent = 'Aquí aparecerán patente, marca, modelo y año cuando busques o pegues los datos.';
      var g = p.querySelector('.g2'); g.parentNode.insertBefore(n, g);
    }
    var vacio = ins.every(function (x) { return !String(x.value || '').trim(); });
    p.classList.toggle('mj-vacio', vacio);
  }

  // 6) Orden lista: íconos en Imprimir y WhatsApp
  function orden() {
    var card = $('#v-orden > .card:not(.fases):not(.resp-banner):not(.adm-doc):not(.rg)');
    if (!card) return;
    if (!card.classList.contains('mj-acciones')) card.classList.add('mj-acciones');
    [['print', 'print'], ['wa', 'wa']].forEach(function (x) {
      var b = card.querySelector(':scope > button[data-a="' + x[0] + '"]');
      if (b && !b.querySelector('svg')) b.insertAdjacentHTML('afterbegin', svg(x[1]));
    });
  }

  // 7) Más: lista tipo Ajustes
  function mas() {
    var c = $('#v-mas .card');
    if (!c || c.getAttribute('data-mj')) return;
    var orden = ['cli', 'veh', 'buscar', 'inv', 'prov', 'cfg', 'ayuda'], por = {};
    $$('button', c).forEach(function (b) {
      var k = clave(b), m = b.textContent.match(/^(.*?)\s*\((\d+)\)\s*$/);
      var tx = m ? m[1] : b.textContent;
      b.innerHTML = '<span class="ic">' + svg(k) + '</span><span class="tx"></span>' + (m ? '<span class="n">' + m[2] + '</span>' : '') + '<span class="ch">›</span>';
      b.querySelector('.tx').textContent = tx;
      b.removeAttribute('style');
      por[k] = b;
    });
    c.innerHTML = '';
    var g1 = document.createElement('p'); g1.className = 'mj-grupo'; g1.textContent = 'Datos del taller'; c.appendChild(g1);
    orden.forEach(function (k) {
      if (k === 'cfg') { var g2 = document.createElement('p'); g2.className = 'mj-grupo'; g2.textContent = 'App'; c.appendChild(g2); }
      if (por[k]) { c.appendChild(por[k]); delete por[k]; }
    });
    Object.keys(por).forEach(function (k) { c.appendChild(por[k]); });
    c.setAttribute('data-mj', '1');
  }

  // 8) Total fijo en Trabajo
  var bar = document.createElement('div');
  bar.className = 'mj-total';
  bar.innerHTML = '<div><small>Total del documento</small><strong></strong></div><button type="button">Ver documento ›</button>';
  bar.querySelector('button').addEventListener('click', function () {
    var b = $('#nav button[data-a="go:orden"]'); if (b) { b.click(); window.scrollTo(0, 0); }
  });
  function total() {
    if (!bar.parentNode && document.body) document.body.appendChild(bar);
    var t = $('#topr'), monto = t ? t.getAttribute('data-total') : '';
    var on = vistaActual() === 'trabajo' && !!monto;
    bar.classList.toggle('on', on);
    document.body.classList.toggle('mj-contotal', on);
    if (on) bar.querySelector('strong').textContent = monto;
  }
  // Se esconde mientras escribes, para no tapar el teclado ni los campos
  document.addEventListener('focusin', function (e) { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) bar.classList.add('oculto'); });
  document.addEventListener('focusout', function () { setTimeout(function () { var a = document.activeElement; if (!a || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) bar.classList.remove('oculto'); }, 60); });

  function aplicar() {
    try { encabezado(); barra(); pasos(); avisos(); reconocidos(); orden(); mas(); total(); } catch (e) { if (window.console) console.warn('mejoras', e); }
  }
  var pendiente = false;
  function programar() { if (pendiente) return; pendiente = true; requestAnimationFrame(function () { pendiente = false; aplicar(); }); }
  function iniciar() {
    aplicar();
    new MutationObserver(programar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('#parsed')) programar(); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
