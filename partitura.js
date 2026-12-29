// Análisis de la canción completa. No comparte estado con el reproductor.
(() => {
  'use strict';

  const { abs, ceil, cos, exp, floor, log2, max, min, PI, round, sin, sqrt } = Math;
  const finito = Number.isFinite;
  const FPS = 20;
  const SILENCIO = 1e-8;

  function percentil(ordenados, p) {
    return ordenados[floor(p * (ordenados.length - 1))] || 0;
  }

  function prepararFFT(n, rate) {
    const ventana = new Float32Array(n);
    const inverso = new Uint32Array(n / 2);
    const seno = new Float64Array(n / 2);
    const coseno = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) {
      ventana[i] = 0.5 - 0.5 * cos(2 * PI * i / n);
      if (i < n / 2) {
        inverso[i] = (inverso[i >> 1] >> 1) | ((i & 1) * n / 4);
        seno[i] = -sin(2 * PI * i / n);
        coseno[i] = cos(2 * PI * i / n);
      }
    }
    const cortes = [30, 75, 150, 250, 500, 1000, 2000, 4000, 8000, Infinity]
      .map(hz => hz >= rate / 2 ? n / 2 + 1 : max(1, ceil(hz * n / rate)));
    return {
      n, ventana, inverso, seno, coseno, cortes,
      real: new Float64Array(n / 2 + 1), imag: new Float64Array(n / 2 + 1),
      muestras: new Float32Array(n), anterior: new Float32Array(n / 2 + 1)
    };
  }

  function transformar(fft) {
    const { n, real, imag, inverso, muestras, ventana, seno, coseno } = fft;
    // Las muestras pares e impares caben juntas en una FFT compleja de tamaño n/2.
    const m = n / 2;
    for (let i = 0; i < m; i++) {
      real[inverso[i]] = muestras[2 * i] * ventana[2 * i];
      imag[inverso[i]] = muestras[2 * i + 1] * ventana[2 * i + 1];
    }
    for (let mitad = 1; mitad < m; mitad *= 2) {
      const paso = n / (2 * mitad);
      for (let base = 0; base < m; base += 2 * mitad) {
        for (let i = base, k = 0; i < base + mitad; i++, k += paso) {
          const j = i + mitad;
          const r = real[j] * coseno[k] - imag[j] * seno[k];
          const s = real[j] * seno[k] + imag[j] * coseno[k];
          real[j] = real[i] - r;
          imag[j] = imag[i] - s;
          real[i] += r;
          imag[i] += s;
        }
      }
    }
    // Simetría conjugada. Nyquist no tiene pareja y la continua se descarta.
    real[m] = (real[0] - imag[0]) / sqrt(2);
    for (let k = 1; k <= m / 2; k++) {
      const j = m - k;
      const parR = (real[k] + real[j]) / 2;
      const parI = (imag[k] - imag[j]) / 2;
      const imparR = (imag[k] + imag[j]) / 2;
      const imparI = (real[j] - real[k]) / 2;
      const r = coseno[k] * imparR - seno[k] * imparI;
      const s = seno[k] * imparR + coseno[k] * imparI;
      real[k] = parR + r;
      imag[k] = parI + s;
      real[j] = parR - r;
      imag[j] = s - parI;
    }
  }

  // Solo sobreviven al cuadro el espectro anterior y nueve sumas por medio segundo.
  function espectro(fft, datos, cuadro, tiempo) {
    transformar(fft);
    const { n, real, imag, anterior, cortes } = fft;
    const { niveles, flujo, timbre } = datos;
    const tramo = floor(tiempo * 2) * 9;
    const destino = floor(tiempo * FPS);
    const escala = 2 / (n * n * 0.375);
    let cambio = 0, sumaLineal = 0, potenciaTotal = 0;
    let bajos = 0, medios = 0, altos = 0;
    for (let b = 0; b < 9; b++) {
      let suma = 0;
      for (let k = cortes[b]; k < cortes[b + 1]; k++) {
        const potencia = real[k] * real[k] + imag[k] * imag[k];
        suma += potencia;
        const amplitud = sqrt(potencia);
        sumaLineal += amplitud;
        const delta = max(0, amplitud - anterior[k]);
        cambio += delta * delta;
        anterior[k] = amplitud;
      }
      potenciaTotal += suma;
      suma *= escala;
      timbre[tramo + b] += suma;
      if (b < 2) bajos += suma;
      if (b >= 3 && b < 6) medios += suma;
      if (b >= 7) altos += suma;
    }
    flujo[cuadro] = sqrt(cambio * escala);
    // En ruido blanco la media de las magnitudes se acerca a 0,89 veces su RMS.
    if (sumaLineal ** 2 > 0.8 ** 2 * (n / 2) * potenciaTotal) {
      datos.ruido[cuadro] = sqrt(potenciaTotal * escala);
    }
    niveles[0][destino] = max(niveles[0][destino], sqrt(bajos));
    niveles[1][destino] = max(niveles[1][destino], sqrt(medios));
    niveles[2][destino] = max(niveles[2][destino], sqrt(altos));
  }

  function muestra(x) {
    return finito(x) && abs(x) < 1e12 ? x : 0;
  }

  function reservar(bloques, dur, dt) {
    const cuadros = ceil(dur * FPS);
    return {
      dt, rms: new Float32Array(bloques), bajo: new Float32Array(bloques),
      niveles: Array.from({ length: 4 }, () => new Float32Array(cuadros)),
      flujo: new Float32Array(ceil(bloques / 4)),
      ruido: new Float32Array(ceil(bloques / 4)),
      timbre: new Float32Array(ceil(dur * 2) * 9)
    };
  }

  function medir(canal, rate, dur) {
    const salto = max(1, round(rate / 200));
    const bloques = ceil(canal.length / salto);
    const datos = reservar(bloques, dur, salto / rate);
    const n = 2 ** ceil(log2(max(64, 0.04 * rate)));
    const fft = prepararFFT(n, rate);
    // Bloqueo de continua y paso bajo Butterworth para localizar el comienzo del bombo.
    const fuga = 1 - exp(-2 * PI * 22 / rate);
    const w = 2 * PI * min(155 / rate, 0.4);
    const a = sin(w) / sqrt(2);
    const b = (1 - cos(w)) / (2 * (1 + a));
    const c = 2 * cos(w) / (1 + a);
    const d = (a - 1) / (1 + a);
    let continua = muestra(canal[0]), z1 = 0, z2 = 0;
    let cuadro = 0, centro = 0;
    // Ventana centrada, con ceros a ambos lados. Se desplaza de cuatro en cuatro bloques.
    let escritura = n / 2;
    function avanzar() {
      espectro(fft, datos, cuadro++, centro / rate);
      centro += 4 * salto;
      fft.muestras.copyWithin(0, 4 * salto);
      escritura -= 4 * salto;
    }
    for (let i = 0, j = 0; j < bloques; j++) {
      let total = 0, grave = 0;
      const fin = min(canal.length, i + salto);
      const cuenta = fin - i;
      for (; i < fin; i++) {
        const x = muestra(canal[i]) - continua;
        continua += fuga * x;
        const y = b * x + z1;
        z1 = 2 * b * x + c * y + z2;
        z2 = b * x + d * y;
        total += x * x;
        grave += y * y;
        fft.muestras[escritura++] = x;
        if (escritura === n) avanzar();
      }
      datos.bajo[j] = sqrt(grave / cuenta);
      const nivel = datos.rms[j] = sqrt(total / cuenta);
      const k = floor(j * salto * FPS / rate);
      datos.niveles[3][k] = max(datos.niveles[3][k], nivel);
      // Evita procesar números subnormales en colas largas de silencio digital.
      if (abs(continua) < 1e-20) continua = 0;
      if (abs(z1) + abs(z2) < 1e-20) z1 = z2 = 0;
    }
    while (centro < canal.length) {
      fft.muestras.fill(0, escritura);
      avanzar();
    }
    return datos;
  }

  function fondo(ruido) {
    const planos = ruido.filter(x => x > SILENCIO);
    if (planos.length < max(12, ruido.length * 0.08)) return 0;
    return percentil(planos.sort(), 0.5);
  }

  function normalizar(niveles, salida, ruido, rate) {
    const total = niveles[3].slice().sort();
    const referencia = max(percentil(total, 0.98), percentil(total, 1) * 0.06);
    const nyquist = rate / 2;
    const anchos = [120, 1750, max(0, nyquist - 4000), nyquist];
    for (let b = 0; b < 4; b++) {
      const serie = niveles[b];
      const orden = b === 3 ? total : serie.slice().sort();
      const techo = max(percentil(orden, 0.98), percentil(orden, 1) * 0.08);
      const base = percentil(orden, 0.1);
      const blanco = ruido * sqrt(anchos[b] / nyquist);
      const suelo = max(SILENCIO, referencia * 0.012, min(base, techo * 0.75),
        blanco * [2.1, 1.4, 1.25, 1.35][b]);
      // Un tono sostenido mantiene nivel. Una banda residual no gana todo el contraste.
      const escala = 255 / max(techo - suelo, referencia * 0.06, blanco, SILENCIO);
      for (let i = 0; i < serie.length; i++) {
        salida[4 * i + b] = round(min(255, max(0, serie[i] - suelo) * escala));
      }
    }
    return referencia;
  }

  function silueta(rms, dt, resultado, ruido) {
    const { forma, dur } = resultado;
    const orden = rms.slice().sort();
    const pico = percentil(orden, 1);
    if (pico <= SILENCIO) return;
    const umbral = max(SILENCIO, 0.004 * percentil(orden, 0.99), pico * 0.0005,
      ruido < pico * 0.1 ? ruido * 1.6 : 0);
    let primero = 0, ultimo = rms.length - 1;
    while (rms[primero] < umbral) primero++;
    while (rms[ultimo] < umbral) ultimo--;
    resultado.inicio = primero * dt;
    resultado.fin = min(dur, (ultimo + 1) * dt);

    const curva = new Float32Array(forma.length);
    let cima = 0;
    for (let i = 0; i < curva.length; i++) {
      const desde = floor(i * dur / (dt * curva.length));
      const hasta = min(rms.length, ceil((i + 1) * dur / (dt * curva.length)));
      let suma = 0;
      for (let j = desde; j < hasta; j++) suma += rms[j] * rms[j];
      curva[i] = sqrt(sqrt(suma / (hasta - desde)));
      cima = max(cima, curva[i]);
    }
    for (let i = 0; i < curva.length; i++) forma[i] = round(255 * curva[i] / cima);
  }

  function seleccionar(picos, piso) {
    const orden = Float32Array.from(picos, p => p.fuerza).sort();
    const corte = max(piso, 0.45 * percentil(orden, 0.9));
    const fuertes = [];
    for (const p of picos) {
      if (p.fuerza < corte) continue;
      const previo = fuertes[fuertes.length - 1];
      if (previo && p.t - previo.t < 0.121) {
        if (p.fuerza > previo.fuerza) fuertes[fuertes.length - 1] = p;
      } else fuertes.push(p);
    }
    return fuertes;
  }

  function bombos({ bajo, dt, niveles }, referencia, ruido) {
    const subida = new Float32Array(bajo.length);
    for (let i = 0; i < bajo.length; i++) {
      let antes = 0, despues = 0;
      for (let k = max(0, i - 16); k < i - 1; k++) antes = max(antes, bajo[k]);
      for (let k = i; k < min(i + 4, bajo.length); k++) despues += bajo[k] ** 2;
      subida[i] = sqrt(despues / 4) - 1.1 * antes;
    }
    const picos = [];
    for (let i = 0; i < bajo.length; i++) {
      if (subida[i] <= 0 || subida[i] <= subida[i - 1] || subida[i] < subida[i + 1]) continue;
      // Retroceder desde la máxima subida al pie del ataque.
      let j = i;
      const limite = subida[i] * 0.25;
      while (j > 0 && j > i - 4 && bajo[j - 1] > limite) j--;
      while (j < i + 3 && bajo[j] < limite) j++;
      const t = j * dt;
      const k = floor(t * FPS);
      // Un ataque de medios también excita el filtro durante unos milisegundos.
      const grave = max(niveles[0][k], niveles[0][k + 1] || 0);
      if (grave > 0.14 * niveles[3][k]) picos.push({ t, fuerza: subida[i] });
    }
    return seleccionar(picos, max(SILENCIO, referencia * 0.085, ruido * 1.25));
  }

  function ataquesEspectrales({ flujo, dt }, referencia) {
    const picos = [];
    for (let i = 1; i < flujo.length - 1; i++) {
      if (flujo[i] < flujo[i - 1] || flujo[i] <= flujo[i + 1]) continue;
      let base = 0;
      for (let j = max(0, i - 6); j < i; j++) base += flujo[j];
      picos.push({ t: max(0, (i - 0.5) * 4 * dt), fuerza: flujo[i] - base / min(i, 6) });
    }
    return seleccionar(picos, max(SILENCIO, referencia * 0.09));
  }

  // Suma circular de las fases. Una vuelta de desfase a lo largo del tema
  // equivale a 1/duración Hz. Muestreamos cada 1/6 de vuelta.
  function candidatos(picos, peso, lapso) {
    const seno = new Float64Array(1024);
    for (let i = 0; i < seno.length; i++) seno[i] = sin(2 * PI * i / seno.length);
    const pasos = ceil((180 - 70) / 60 * lapso * 6);
    const lista = [];
    for (let k = 0; k <= pasos; k++) {
      const hz = (70 + 110 * k / pasos) / 60;
      let x = 0, y = 0;
      for (let i = 0; i < picos.length; i++) {
        const a = (picos[i].t * hz * 1024 + 0.5) & 1023;
        x += peso[i] * seno[(a + 256) & 1023];
        y += peso[i] * seno[a];
      }
      lista.push({ hz, fase: Math.atan2(y, x) / (2 * PI * hz), potencia: x * x + y * y });
    }
    lista.sort((a, b) => b.potencia - a.potencia);
    const mejores = [];
    for (const pulso of lista) {
      if (mejores.some(p => abs(p.hz - pulso.hz) < 0.025)) continue;
      mejores.push(pulso);
      if (mejores.length === 6) break;
    }
    return mejores;
  }

  // Mínimos cuadrados sobre el número entero de pulso. Cada pasada reduce
  // la influencia de síncopas y golpes ajenos a la rejilla.
  function ajustar(picos, peso, candidato) {
    let paso = 1 / candidato.hz, fase = candidato.fase;
    for (const ancho of [0.08, 0.04, 0.02]) {
      let s = 0, x = 0, y = 0, xx = 0, xy = 0;
      for (let i = 0; i < picos.length; i++) {
        const t = picos[i].t;
        const n = round((t - fase) / paso);
        const error = t - fase - n * paso;
        const w = peso[i] / (1 + (error / ancho) ** 2);
        s += w;
        x += w * n;
        y += w * t;
        xx += w * n * n;
        xy += w * n * t;
      }
      if (s * xx <= x * x) break;
      paso = max(60 / 180, min(60 / 70, (s * xy - x * y) / (s * xx - x * x)));
      fase = (y - paso * x) / s;
    }
    fase = (fase % paso + paso) % paso;
    // Una desviación menor que medio bloque no debe saltarse un ataque en t = 0.
    if (picos[0].t === 0 && min(fase, paso - fase) < 0.0025) fase = 0;
    return { paso, fase };
  }

  function estimarPulso(picos) {
    const vacio = { bpm: 0, fase: 0, confianza: 0 };
    if (picos.length < 7) return vacio;
    const lapso = picos[picos.length - 1].t - picos[0].t;
    if (lapso < 4) return vacio;
    const orden = Float32Array.from(picos, p => p.fuerza).sort();
    const escala = percentil(orden, 0.8);
    const peso = Float64Array.from(picos, p => min(1.4, p.fuerza / escala) ** 2);
    const suma = peso.reduce((a, b) => a + b);
    let mejor = vacio, maximo = 0;
    for (const candidato of candidatos(picos, peso, lapso)) {
      const { paso, fase } = ajustar(picos, peso, candidato);
      let cerca = 0, exactos = 0, aciertos = 0;
      for (let i = 0; i < picos.length; i++) {
        const t = picos[i].t - fase;
        const error = abs(t - round(t / paso) * paso);
        cerca += peso[i] / (1 + (error / 0.035) ** 2);
        exactos += peso[i] / (1 + (error / 0.009) ** 2);
        if (error < 0.04) aciertos++;
      }
      // Penaliza el doble de tempo si deja vacíos los pulsos intermedios.
      const ocupacion = min(1, aciertos / (1 + lapso / paso));
      const bpm = 60 / paso;
      const acento = 1 - 0.08 * abs(log2(bpm / 115));
      const valor = (0.6 * cerca + 0.4 * exactos) / suma * sqrt(ocupacion) * acento;
      if (valor <= maximo || aciertos < 6 || cerca < suma * 0.48 || ocupacion < 0.22) continue;
      maximo = valor;
      const confianza = min(1, exactos / suma * 1.08) * min(1, aciertos / 16) * sqrt(ocupacion);
      mejor = { bpm, fase, confianza };
    }
    return mejor.confianza < 0.18 ? vacio : mejor;
  }

  function ritmo(datos, referencia, resultado, ruido) {
    const graves = bombos(datos, referencia, ruido);
    resultado.golpes = Float32Array.from(graves, p => p.t);
    let pulso = estimarPulso(graves);
    if (pulso.confianza < 0.5) {
      const alterno = estimarPulso(ataquesEspectrales(datos, referencia));
      if (alterno.confianza > pulso.confianza) pulso = alterno;
    }
    Object.assign(resultado, pulso);
  }

  function secciones(timbre, referencia, dur) {
    const bloques = floor(dur * 2);
    const novedades = [];
    const novedad = new Float32Array(bloques);
    const piso = (referencia * 0.04) ** 2 * 25;
    // Distancia entre centroides de timbre a ambos lados de cada corte.
    // El logaritmo deja que cambie el color aunque el bajo domine la mezcla.
    for (let i = 0; i < timbre.length; i++) timbre[i] = Math.log1p(timbre[i] / piso);
    for (let i = 8; i <= bloques - 8; i++) {
      let distancia = 0;
      for (let b = 0; b < 9; b++) {
        let delta = 0;
        for (let j = 0; j < 8; j++) {
          delta += timbre[(i + j) * 9 + b] - timbre[(i - 1 - j) * 9 + b];
        }
        distancia += (delta / 8) ** 2;
      }
      novedad[i] = distancia;
    }
    for (let i = 8; i <= bloques - 8; i++) {
      const distancia = novedad[i];
      if (distancia > 2.25 && distancia > novedad[i - 1] && distancia >= novedad[i + 1]) {
        novedades.push({ t: i / 2, distancia });
      }
    }
    novedades.sort((a, b) => b.distancia - a.distancia);
    const cortes = [];
    for (const { t } of novedades) {
      if (cortes.every(s => abs(s - t) >= 8)) cortes.push(t);
      if (cortes.length === 16) break;
    }
    return cortes.sort((a, b) => a - b);
  }

  function analizar(canal, rate) {
    if (!finito(rate) || rate <= 0 || rate > 768000) throw new RangeError('Frecuencia de muestreo inválida');
    const dur = canal.length / rate;
    const resultado = {
      v: 1, dur, fps: FPS, bandas: new Uint8Array(4 * ceil(dur * FPS)),
      forma: new Uint8Array(400), golpes: new Float32Array(0),
      bpm: 0, fase: 0, confianza: 0, secciones: [], inicio: 0, fin: 0
    };
    if (!canal.length) return resultado;
    const datos = medir(canal, rate, dur);
    const ruido = fondo(datos.ruido);
    silueta(datos.rms, datos.dt, resultado, ruido);
    if (resultado.fin > 0) {
      const referencia = normalizar(datos.niveles, resultado.bandas, ruido, rate);
      ritmo(datos, referencia, resultado, ruido);
      resultado.secciones = secciones(datos.timbre, referencia, resultado.fin)
        .filter(t => t >= resultado.inicio + 4);
    }
    return resultado;
  }

  globalThis.LiquidPartitura = { analizar };
  if (typeof globalThis.WorkerGlobalScope === 'function' && globalThis instanceof globalThis.WorkerGlobalScope
      && typeof globalThis.postMessage === 'function') {
    globalThis.onmessage = ({ data }) => {
      const { id, canal, rate } = data;
      try {
        const partitura = analizar(canal, rate);
        globalThis.postMessage({ id, partitura }, [
          partitura.bandas.buffer, partitura.forma.buffer, partitura.golpes.buffer
        ]);
      } catch (error) {
        globalThis.postMessage({ id, error: String(error) });
      }
    };
  }
})();
