/* QR para la pantalla de la tele: la versión corta y en ES5 de qrMatriz (app.js). Modo byte, corrección M, versiones
   2 a 6 (hasta 106 letras sin acentos) y siempre la misma máscara: es un QR válido, y basta para el enlace del código. */
window.liquidQr = (function () {
  'use strict';
  var ECC = [0, 0, 16, 26, 18, 24, 16];      // bytes de corrección por bloque
  var BLOQUES = [0, 0, 1, 1, 2, 2, 4];
  var TOTAL = [0, 0, 44, 70, 100, 134, 172]; // bytes en total
  function mul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
    return z;
  }
  function divisor(grado) {
    var r = [];
    var i;
    for (i = 0; i < grado; i++) r.push(i === grado - 1 ? 1 : 0);
    var raiz = 1;
    for (i = 0; i < grado; i++) {
      for (var j = 0; j < grado; j++) { r[j] = mul(r[j], raiz); if (j + 1 < grado) r[j] ^= r[j + 1]; }
      raiz = mul(raiz, 2);
    }
    return r;
  }
  function resto(datos, div) {
    var r = div.map(function () { return 0; });
    datos.forEach(function (b) {
      var f = b ^ r.shift();
      r.push(0);
      div.forEach(function (c, i) { r[i] ^= mul(c, f); });
    });
    return r;
  }
  function matriz(texto) {
    var v = 2;
    while (v < 7 && texto.length + 2 > TOTAL[v] - ECC[v] * BLOQUES[v]) v++;
    if (v > 6) throw new Error('qr_largo');
    var cap = TOTAL[v] - ECC[v] * BLOQUES[v];
    var bits = [];
    function meter(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    var i;
    var j;
    meter(4, 4);
    meter(texto.length, 8);
    for (i = 0; i < texto.length; i++) meter(texto.charCodeAt(i) & 255, 8);
    meter(0, 4);
    for (i = 0; bits.length < cap * 8; i++) meter(i % 2 ? 0x11 : 0xec, 8);
    var bytes = [];
    for (i = 0; i < bits.length; i += 8) {
      var b = 0;
      for (j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      bytes.push(b);
    }
    // En estas versiones todos los bloques miden lo mismo
    var nb = BLOQUES[v];
    var largo = cap / nb;
    var div = divisor(ECC[v]);
    var bloques = [];
    for (i = 0; i < nb; i++) {
      var d = bytes.slice(i * largo, (i + 1) * largo);
      bloques.push(d.concat(resto(d, div)));
    }
    var final = [];
    for (i = 0; i < bloques[0].length; i++) for (j = 0; j < nb; j++) final.push(bloques[j][i]);

    var n = v * 4 + 17;
    var m = [];
    var fijo = [];
    var x;
    var y;
    for (y = 0; y < n; y++) { m.push([]); fijo.push([]); }
    function fijar(cx, cy, o) { m[cy][cx] = o; fijo[cy][cx] = true; }
    for (i = 0; i < n; i++) { fijar(6, i, i % 2 === 0); fijar(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (p) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var lejos = Math.max(Math.abs(dx), Math.abs(dy));
        var xx = p[0] + dx;
        var yy = p[1] + dy;
        if (xx >= 0 && xx < n && yy >= 0 && yy < n) fijar(xx, yy, lejos !== 2 && lejos !== 4);
      }
    });
    for (y = -2; y <= 2; y++) for (x = -2; x <= 2; x++) fijar(n - 7 + x, n - 7 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    // Formato: corrección M con la máscara 0
    var f = 0x5412;
    function bit(k) { return ((f >>> k) & 1) === 1; }
    for (i = 0; i <= 5; i++) fijar(8, i, bit(i));
    fijar(8, 7, bit(6));
    fijar(8, 8, bit(7));
    fijar(7, 8, bit(8));
    for (i = 9; i < 15; i++) fijar(14 - i, 8, bit(i));
    for (i = 0; i < 8; i++) fijar(n - 1 - i, 8, bit(i));
    for (i = 8; i < 15; i++) fijar(8, n - 15 + i, bit(i));
    fijar(8, n - 8, true);

    var k = 0;
    for (var der = n - 1; der >= 1; der -= 2) {
      if (der === 6) der = 5;
      for (var vert = 0; vert < n; vert++) for (j = 0; j < 2; j++) {
        x = der - j;
        y = ((der + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (fijo[y][x]) continue;
        var valor = k < final.length * 8 && ((final[k >>> 3] >>> (7 - (k & 7))) & 1) === 1;
        k++;
        m[y][x] = valor !== ((x + y) % 2 === 0);
      }
    }
    return m;
  }
  return function (texto) {
    var m = matriz(texto);
    var lado = m.length + 8;
    var d = '';
    m.forEach(function (fila, y) { fila.forEach(function (o, x) { if (o) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }); });
    return '<svg viewBox="0 0 ' + lado + ' ' + lado + '" shape-rendering="crispEdges" role="img" aria-label="Código QR para conectar tu teléfono"><rect width="' + lado + '" height="' + lado + '" fill="#fff"/><path d="' + d + '" fill="#0a0a0b"/></svg>';
  };
}());
