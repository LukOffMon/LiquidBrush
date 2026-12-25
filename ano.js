/* =========================================================
   Tu Año Líquido, la película (v124)
   Un solo cuerpo de metal líquido recorre todo el resumen y toma la forma de los datos de cada persona:
   sus minutos, su reloj, su género, el nombre de su artista, su disco del año y, al final, su escultura.
   - Lo carga app.js al abrir el resumen (sección «Tu Año Líquido»), en cualquier dispositivo con WebGL 2, también en
     modo MP3. Con «Reducir movimiento» va en calma: sin sacudidas ni salpicaduras. Sin WebGL 2, la versión ligera.
   - Este mismo archivo es también el trabajador que infla las formas (abajo, «Taller»), para no trabar la imagen.
   - Todo se calcula y se dibuja en el dispositivo: no se manda nada a ningún sitio.
   - Los textos van aquí en los tres idiomas; los nombres de géneros y personalidades los traduce la app.
   ========================================================= */
(() => {
  'use strict';

  /* ---------- Taller: de un dibujo plano a un volumen ----------
     Dentro de la forma resuelve ∇²u = −1 (así se infla una membrana) y fuera guarda la distancia en negativo.
     En un círculo, 4u = r² − ρ²: la misma fórmula que las gotas del sombreador, y por eso se funden sin costura. */
  function inflar(mascara, W, H, redondeo, pasadas) {
    const N = W * H;
    let m = Float32Array.from(mascara);
    // Redondea las esquinas: desenfoque de caja (dos veces) y corte a la mitad
    const caja = (a, r, paso, largo, saltos, n) => {
      const b = new Float32Array(N);
      for (let k = 0; k < n; k++) {
        const o = k * saltos;
        let s = 0;
        for (let i = -r; i <= r; i++) s += a[o + Math.min(largo - 1, Math.max(0, i)) * paso];
        for (let i = 0; i < largo; i++) {
          b[o + i * paso] = s / (2 * r + 1);
          s += a[o + Math.min(largo - 1, i + r + 1) * paso] - a[o + Math.max(0, i - r) * paso];
        }
      }
      return b;
    };
    if (redondeo) for (let k = 0; k < 2; k++) m = caja(caja(m, redondeo, 1, W, W, H), redondeo, W, H, 1, W);
    const dentro = Uint8Array.from(m, (v) => (v >= 127 ? 1 : 0));

    // De gruesa a fina: cada nivel empieza con la solución del anterior
    const niveles = [{ d: dentro, w: W, h: H }];
    while (Math.min(niveles[0].w, niveles[0].h) > 40) {
      const { d, w, h } = niveles[0];
      const w2 = w >> 1;
      const h2 = h >> 1;
      const e = new Uint8Array(w2 * h2);
      for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
        const p = 2 * y * w + 2 * x;
        e[y * w2 + x] = d[p] + d[p + 1] + d[p + w] + d[p + w + 1] >= 2 ? 1 : 0;
      }
      niveles.unshift({ d: e, w: w2, h: h2 });
    }
    let u = null;
    niveles.forEach(({ d, w, h }, k) => {
      const n = new Float32Array(w * h);
      if (u) {
        const a = niveles[k - 1];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (d[y * w + x]) n[y * w + x] = 4 * u[Math.min(a.h - 1, y >> 1) * a.w + Math.min(a.w - 1, x >> 1)];
        }
      }
      const vueltas = k === 0 ? 120 : 34;
      for (let v = 0; v < vueltas; v++) {
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          if (d[p]) n[p] += 1.6 * ((n[p - 1] + n[p + 1] + n[p - w] + n[p + w] + 1) / 4 - n[p]);
        }
      }
      u = n;
    });

    // Distancia exacta al borde desde fuera (Felzenszwalb y Huttenlocher), por columnas y por filas
    const INF = 1e12;
    const dist = Float64Array.from(dentro, (v) => (v ? 0 : INF));
    const una = (o, paso, n) => {
      const f = new Float64Array(n);
      const v = new Int32Array(n);
      const z = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) f[i] = dist[o + i * paso];
      let k = 0;
      z[0] = -INF;
      z[1] = INF;
      for (let q = 1; q < n; q++) {
        let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
        while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; dist[o + q * paso] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    for (let x = 0; x < W; x++) una(x, W, H);
    for (let y = 0; y < H; y++) una(y * W, 1, W);

    let max = 0;
    for (let p = 0; p < N; p++) if (u[p] > max) max = u[p];
    const pendiente = Math.max(0.08, (2 * Math.sqrt(max * 4)) / H);
    let campo = new Float32Array(N);
    for (let p = 0; p < N; p++) campo[p] = dentro[p] ? (u[p] * 4) / (H * H) : (-pendiente * (Math.sqrt(dist[p]) - 0.5)) / H;
    for (let k = 0; k < pasadas; k++) for (const paso of [1, W]) {
      const n = campo.slice();
      for (let p = 2 * paso; p < N - 2 * paso; p++) n[p] = (campo[p - 2 * paso] + 4 * campo[p - paso] + 6 * campo[p] + 4 * campo[p + paso] + campo[p + 2 * paso]) / 16;
      campo = n;
    }

    // Por dónde gotea: los puntos más bajos de cada zona, separados entre sí
    const bajos = [];
    for (let x = 3; x < W - 3; x += 3) {
      let y = H - 2;
      while (y > 0 && !dentro[y * W + x]) y--;
      if (y > 0) bajos.push([x, y]);
    }
    const pies = [];
    for (let k = 0; k < 5 && bajos.length; k++) {
      const [a, b] = [(W * k) / 5, (W * (k + 1)) / 5];
      const zona = bajos.filter(([x]) => x >= a && x < b).sort((p, q) => q[1] - p[1]);
      if (!zona.length) continue;
      const fondo = zona.filter(([, y]) => y >= zona[0][1] - 2);
      const [x, y] = fondo[fondo.length >> 1];
      pies.push((x / W - 0.5) * (W / H), 0.5 - y / H);
    }
    return { campo, pies };
  }

  if (typeof document === 'undefined') {
    self.onmessage = ({ data: { id, mascara, W, H, redondeo, pasadas } }) => {
      const { campo, pies } = inflar(mascara, W, H, redondeo, pasadas);
      self.postMessage({ id, campo, pies }, [campo.buffer]);
    };
    return;
  }

  /* ---------- Textos ---------- */
  const TEXTOS = {
    es: {
      titulo: 'Tu Año Líquido', empezar: 'Empezar', preparando: 'Fundiendo tu año…',
      portada: (n) => `${n} minutos de música, convertidos en metal.`, pista: 'Súbele el volumen. Toca para avanzar y mantén pulsado para pausar.',
      escuchaste: 'Este año escuchaste', minutos: 'minutos', dias: (n) => `Son ${n} días enteros, con sus noches.`, horas: (n) => `Son ${n} horas.`,
      primera: 'Todo empezó aquí', primeraFin: 'La primera que sonó de verdad en tu año.',
      dia: 'Cada gota es un día', diasCon: (n) => (n === 1 ? 'un día con música' : `${n} días con música`), racha: (n) => (n === 1 ? 'día seguido' : 'días seguidos'), rachaFin: 'Tu racha más larga. No soltaste los audífonos.',
      hora: 'Tu hora', franja: { madrugada: 'Cuando todos dormían.', manana: 'Antes de que empezara el día.', tarde: 'En plena tarde.', atardecer: 'Mientras caía el sol.', noche: 'Con la noche recién abierta.' },
      diaSemana: (d) => `Y tu día, el ${d}.`,
      record: 'Hubo un día que no paraste', recordMin: (n) => `${n} minutos en un solo día.`, recordTema: (c, a) => `Sonó sobre todo «${c}», de ${a}.`,
      genero: 'Tu año sonó a', generoFin: (n) => (n === 1 ? 'No te moviste de ahí.' : `Y a ${n - 1} ${n === 2 ? 'género' : 'géneros'} más.`),
      artistaAntes: 'Y alguien estuvo ahí todo el año', artista: 'Tu artista', artistaFin: (m, n) => `${m} minutos juntos, ${n === 1 ? 'con una sola canción' : `con ${n} canciones`}.`,
      cinco: 'Los que más sonaron', min: 'min',
      adivina: '¿Cuál fue tu canción del año?', adivinaPista: 'Elige una', acierto: 'Te conoces bien.', fallo: 'No. Ahora verás.', sinElegir: 'Mejor lo descubres.',
      uno: 'Tu canción del año', veces: (n) => (n === 1 ? 'La pusiste una vez y no hizo falta más.' : `La pusiste ${n} veces.`), unoMin: (n) => `${n} minutos con ella.`, girar: 'Arrástralo',
      persoAntes: 'Todo eso junto te convierte en', toques: (a) => `Con toques de ${a.join(' y ')}.`,
      forma: (y) => `Esta es la forma de tu ${y}`, formaFin: 'El borde son tus días, de enero a diciembre. Nadie más tiene una igual.', formaPista: 'Gírala',
      fin: (y) => `Tu ${y}, para llevar`, video: 'Hacer mi video', grabando: (n) => `Grabando, ${n} s`, compartirVideo: 'Compartir mi video', videoMal: 'No se pudo grabar aquí',
      tarjeta: 'Compartir tarjeta', lista: 'Guardar mis canciones', listaHecha: 'Guardadas en tus playlists', otra: 'Ver otra vez', cerrar: 'Cerrar',
      pausar: 'Pausar', seguir: 'Seguir', sonidoSi: 'Quitar el sonido', sonidoNo: 'Poner el sonido', antes: 'Escena anterior', despues: 'Escena siguiente', progreso: (a, b) => `Escena ${a} de ${b}`,
      tarjetaMin: 'minutos', tarjetaDias: 'días con música', tarjetaCanciones: 'Mis canciones', tarjetaArtistas: 'Mis artistas', vMin: 'minutos este año', vGenero: 'Mi año sonó a', vArtista: 'Mi artista', vCancion: 'Mi canción del año', vForma: (y) => `La forma de mi ${y}`
    },
    en: {
      titulo: 'Your Liquid Year', empezar: 'Start', preparando: 'Melting your year…',
      portada: (n) => `${n} minutes of music, turned into metal.`, pista: 'Turn it up. Tap to move on, press and hold to pause.',
      escuchaste: 'This year you played', minutos: 'minutes', dias: (n) => `That’s ${n} whole days, nights included.`, horas: (n) => `That’s ${n} hours.`,
      primera: 'It all started here', primeraFin: 'The first song that really played in your year.',
      dia: 'Every drop is a day', diasCon: (n) => (n === 1 ? 'one day with music' : `${n} days with music`), racha: (n) => (n === 1 ? 'day in a row' : 'days in a row'), rachaFin: 'Your longest streak. The headphones never came off.',
      hora: 'Your hour', franja: { madrugada: 'While everyone else was asleep.', manana: 'Before the day got going.', tarde: 'Right in the afternoon.', atardecer: 'As the sun went down.', noche: 'With the night just opening up.' },
      diaSemana: (d) => `And your day is ${d}.`,
      record: 'One day you just didn’t stop', recordMin: (n) => `${n} minutes in a single day.`, recordTema: (c, a) => `Mostly “${c}”, by ${a}.`,
      genero: 'Your year sounded like', generoFin: (n) => (n === 1 ? 'You never left.' : `And ${n - 1} more ${n === 2 ? 'genre' : 'genres'}.`),
      artistaAntes: 'And someone was there all year', artista: 'Your artist', artistaFin: (m, n) => `${m} minutes together, ${n === 1 ? 'with just one song' : `across ${n} songs`}.`,
      cinco: 'Who you played the most', min: 'min',
      adivina: 'Which was your song of the year?', adivinaPista: 'Pick one', acierto: 'You know yourself well.', fallo: 'Nope. You’ll see.', sinElegir: 'Better to find out.',
      uno: 'Your song of the year', veces: (n) => (n === 1 ? 'You played it once, and once was enough.' : `You played it ${n} times.`), unoMin: (n) => `${n} minutes with it.`, girar: 'Drag it',
      persoAntes: 'Put it all together and you are', toques: (a) => `With a touch of ${a.join(' and ')}.`,
      forma: (y) => `This is the shape of your ${y}`, formaFin: 'The edge is your days, January to December. Nobody else has one like it.', formaPista: 'Spin it',
      fin: (y) => `Your ${y}, to go`, video: 'Make my video', grabando: (n) => `Recording, ${n} s`, compartirVideo: 'Share my video', videoMal: 'Can’t record here',
      tarjeta: 'Share card', lista: 'Save my songs', listaHecha: 'Saved to your playlists', otra: 'Watch again', cerrar: 'Close',
      pausar: 'Pause', seguir: 'Resume', sonidoSi: 'Mute', sonidoNo: 'Unmute', antes: 'Previous scene', despues: 'Next scene', progreso: (a, b) => `Scene ${a} of ${b}`,
      tarjetaMin: 'minutes', tarjetaDias: 'days with music', tarjetaCanciones: 'My songs', tarjetaArtistas: 'My artists', vMin: 'minutes this year', vGenero: 'My year sounded like', vArtista: 'My artist', vCancion: 'My song of the year', vForma: (y) => `The shape of my ${y}`
    },
    pt: {
      titulo: 'Seu Ano Líquido', empezar: 'Começar', preparando: 'Derretendo o seu ano…',
      portada: (n) => `${n} minutos de música, transformados em metal.`, pista: 'Aumente o volume. Toque para avançar e segure para pausar.',
      escuchaste: 'Este ano você ouviu', minutos: 'minutos', dias: (n) => `São ${n} dias inteiros, com suas noites.`, horas: (n) => `São ${n} horas.`,
      primera: 'Tudo começou aqui', primeraFin: 'A primeira que tocou de verdade no seu ano.',
      dia: 'Cada gota é um dia', diasCon: (n) => (n === 1 ? 'um dia com música' : `${n} dias com música`), racha: (n) => (n === 1 ? 'dia seguido' : 'dias seguidos'), rachaFin: 'Sua maior sequência. Você não largou os fones.',
      hora: 'Sua hora', franja: { madrugada: 'Enquanto todos dormiam.', manana: 'Antes de o dia engrenar.', tarde: 'No meio da tarde.', atardecer: 'Enquanto o sol caía.', noche: 'Com a noite só começando.' },
      diaSemana: (d) => `E o seu dia: ${d}.`,
      record: 'Teve um dia em que você não parou', recordMin: (n) => `${n} minutos em um só dia.`, recordTema: (c, a) => `Tocou principalmente “${c}”, de ${a}.`,
      genero: 'Seu ano teve som de', generoFin: (n) => (n === 1 ? 'Você não saiu de lá.' : `E de mais ${n - 1} ${n === 2 ? 'gênero' : 'gêneros'}.`),
      artistaAntes: 'E alguém esteve lá o ano todo', artista: 'Seu artista', artistaFin: (m, n) => `${m} minutos juntos, ${n === 1 ? 'com uma música só' : `com ${n} músicas`}.`,
      cinco: 'Quem mais tocou', min: 'min',
      adivina: 'Qual foi a sua música do ano?', adivinaPista: 'Escolha uma', acierto: 'Você se conhece bem.', fallo: 'Não. Você já vai ver.', sinElegir: 'Melhor descobrir.',
      uno: 'Sua música do ano', veces: (n) => (n === 1 ? 'Você tocou uma vez, e bastou.' : `Você tocou ${n} vezes.`), unoMin: (n) => `${n} minutos com ela.`, girar: 'Arraste',
      persoAntes: 'Tudo isso junto faz de você', toques: (a) => `Com toques de ${a.join(' e ')}.`,
      forma: (y) => `Esta é a forma do seu ${y}`, formaFin: 'A borda são os seus dias, de janeiro a dezembro. Ninguém mais tem uma igual.', formaPista: 'Gire',
      fin: (y) => `Seu ${y}, para levar`, video: 'Fazer meu vídeo', grabando: (n) => `Gravando, ${n} s`, compartirVideo: 'Compartilhar meu vídeo', videoMal: 'Não dá para gravar aqui',
      tarjeta: 'Compartilhar cartão', lista: 'Salvar minhas músicas', listaHecha: 'Salvas nas suas playlists', otra: 'Ver de novo', cerrar: 'Fechar',
      pausar: 'Pausar', seguir: 'Continuar', sonidoSi: 'Tirar o som', sonidoNo: 'Ligar o som', antes: 'Cena anterior', despues: 'Próxima cena', progreso: (a, b) => `Cena ${a} de ${b}`,
      tarjetaMin: 'minutos', tarjetaDias: 'dias com música', tarjetaCanciones: 'Minhas músicas', tarjetaArtistas: 'Meus artistas', vMin: 'minutos este ano', vGenero: 'Meu ano teve som de', vArtista: 'Meu artista', vCancion: 'Minha música do ano', vForma: (y) => `A forma do meu ${y}`
    }
  };

  const FUENTE = '"Unbounded", "Syne", "Arial Black", system-ui, sans-serif';
  const TEXTO = '"Onest", "Inter", system-ui, sans-serif';
  const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const suave = (x) => x * x * (3 - 2 * x);
  const frena = (x) => 1 - (1 - x) ** 3;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const claro = (hex) => { const [r, g, b] = rgb(hex); return 0.299 * r + 0.587 * g + 0.114 * b > 0.55; };

  /* ---------- El metal ---------- */
  const GOTAS = 10;
  const VERTICE = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAGMENTO = `#version 300 es
precision highp float;
uniform sampler2D campoA, campoB, fotoA, fotoB;
uniform vec2 res, tam, mira; uniform vec4 posA, posB; // x, y, escala, giro
uniform float t, golpe, derretir, mezcla, unidad, corte, hayA, hayB, lente, chorros, claroA, claroB;
uniform vec3 fondoA, fondoB, tinte, gotas[${GOTAS}]; uniform vec2 fotoCant, pies[5];
out vec4 sale;
// Lectura bicúbica: con la lineal el reflejo sale facetado
float leer(sampler2D s, vec2 uv) {
  vec2 p = uv*tam-.5, f = fract(p); p -= f; vec2 f2 = f*f, f3 = f2*f;
  vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4.-6.*f2+3.*f3)/6., w2 = (1.+3.*f+3.*f2-3.*f3)/6., w3 = f3/6.;
  vec2 g0 = w0+w1, g1 = w2+w3, h0 = (p-.5+w1/g0)/tam, h1 = (p+1.5+w3/g1)/tam;
  return g0.y*(g0.x*texture(s,h0).r+g1.x*texture(s,vec2(h1.x,h0.y)).r)+g1.y*(g0.x*texture(s,vec2(h0.x,h1.y)).r+g1.x*texture(s,h1).r);
}
float une(float a, float b, float k) { float h = max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
float azar(float n) { return fract(sin(n*91.345)*47453.5453); }
vec2 gira(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c*p.x+s*p.y, c*p.y-s*p.x); }
float forma(sampler2D s, vec4 pos, vec2 p) {
  p = gira((p-pos.xy)/pos.z, pos.w);
  p.y += derretir*smoothstep(.15,-.5,p.y)*(.08+.14*sin(p.x*7.+1.7)*sin(p.x*3.1));
  float asp = tam.x/tam.y;
  vec2 uv = vec2(p.x/asp+.5, .5-p.y), cl = clamp(uv, vec2(.006), vec2(.994));
  return (leer(s,cl)-.18*length((uv-cl)*vec2(asp,1.)))*pos.z*pos.z;
}
float chorro(vec2 p, vec2 a, float largo, float r) {
  float y = clamp((a.y-p.y)/max(largo,.001),0.,1.), g = r*mix(1.,.42,smoothstep(0.,.55,y));
  g = mix(g, r*1.12, smoothstep(.72,1.,y)); vec2 d = vec2(p.x-a.x, p.y-(a.y-y*largo)); return g*g-dot(d,d);
}
float F(vec2 q) {
  float am = .003+.006*golpe+.016*derretir; vec2 p = q;
  p.x += am*sin(q.y*9.+t*1.1)+am*.7*sin(q.x*4.3-t*.8);
  p.y += am*.9*sin(q.x*5.1+t*.9)+am*.6*cos(q.x*11.-t*1.3);
  float f = -1.;
  if (hayA > .5 && mezcla < .999) f = forma(campoA, posA, p);
  if (hayB > .5) { float b = forma(campoB, posB, p); f = hayA > .5 && mezcla < .999 ? mix(f, b, mezcla) : b-(1.-mezcla)*.03; }
  else if (hayA > .5) f -= mezcla*.05;
  if (chorros > .01) for (int i = 0; i < 5; i++) {
    if (pies[i].x > 8.) continue;
    float n = float(i), per = 5.+4.*azar(n+3.), fase = fract(t/per+azar(n)), z = posB.z;
    vec2 pie = pies[i]*z+posB.xy;
    float crece = smoothstep(0.,.62,fase)*(1.-smoothstep(.70,.86,fase))*chorros, r = (.016+.008*azar(n+2.))*(.6+.4*z);
    float cuelga = (.05+.09*azar(n+5.));
    f = une(f, chorro(q, pie, crece*cuelga+.001, r*smoothstep(0.,.25,crece)), .004);
    float cae = (fase-.66)/.34;
    if (cae > 0.) { vec2 d = q-vec2(pie.x, pie.y-cuelga-cae*cae*1.3); float g = r*(1.1-cae*.8)*chorros; f = une(f, g*g-dot(d,d), .002); }
  }
  for (int i = 0; i < ${GOTAS}; i++) { vec3 g = gotas[i]; if (g.z > .001) { vec2 d = q-g.xy; f = une(f, g.z*g.z-dot(d,d), .006); } }
  return f;
}
// Estudio: dos ventanas largas, un suelo del color de la escena y el resto a oscuras
vec3 estudio(vec3 r) {
  r.xy += mira; float y = r.y+.10*sin(r.x*2.4+t*.25)+.05*sin(r.x*5.7-t*.2);
  vec3 c = vec3(.006,.005,.012);
  c = mix(c, tinte*.42, smoothstep(-1.,-.25,y)*(1.-smoothstep(-.25,.06,y)));
  c += vec3(.95,.94,1.)*smoothstep(.16,.24,y)*(1.-smoothstep(.40,.66,y));
  c += tinte*.8*smoothstep(-.44,-.36,y)*(1.-smoothstep(-.34,-.20,y));
  c += vec3(1.)*1.3*smoothstep(.80,.9,y)*(1.-smoothstep(.93,1.,y));
  c += tinte*.55*smoothstep(.55,.95,abs(r.x))*smoothstep(-.7,.3,r.z);
  return c;
}
// El fondo: color o portada fundida
vec3 pared(sampler2D foto, vec3 color, float cant, vec2 uv, float asp) {
  if (cant < .01) return color;
  vec2 p = (uv-.5)*(asp > 1. ? vec2(1.,1./asp) : vec2(asp,1.))*.86;
  p += .035*vec2(sin(p.y*7.+t*.5), cos(p.x*6.-t*.4))*(1.+golpe);
  vec3 c = textureLod(foto, vec2(p.x+.5,.5-p.y), 3.6).rgb;
  c = mix(c, color, .45)*(.50+.12*golpe);
  return mix(color, c, cant);
}
float cortina(vec2 px) { // el color nuevo cae desde arriba goteando; >0 = ya ha llegado
  float n = max(7., floor(res.x/res.y*9.)), paso = res.x/n, y = res.y-px.y;
  float base = (corte*corte*1.35-.12)*res.y, d = base-y;
  float col = floor(px.x/paso);
  for (float i = -1.; i < 1.5; i++) {
    float c = col+i, largo = (.10+.34*azar(c+7.))*sin(min(1.,corte*1.2)*3.1416)*res.y;
    vec2 a = vec2((c+.5)*paso, min(y, base+largo)); float r = paso*(.20+.09*azar(c+2.));
    float k = paso*.42, b = r-length(px-a), h = max(k-abs(d-b),0.)/k; d = max(d,b)+h*h*k*.25;
  }
  return d;
}
void main() {
  vec2 px = gl_FragCoord.xy, uv = px/res, q = (px-.5*res)*unidad; float asp = res.x/res.y;
  float nuevo = corte >= 1. ? 1. : corte <= 0. ? 0. : smoothstep(-.7,.7,cortina(px));
  vec3 fondo = nuevo >= 1. ? pared(fotoB,fondoB,fotoCant.y,uv,asp) : nuevo <= 0. ? pared(fotoA,fondoA,fotoCant.x,uv,asp)
    : mix(pared(fotoA,fondoA,fotoCant.x,uv,asp), pared(fotoB,fondoB,fotoCant.y,uv,asp), nuevo);
  float esClaro = mix(claroA, claroB, nuevo);
  float e = max(unidad, .0012), f = F(q);
  // Alrededor del metal: resplandor sobre lo oscuro, sombra sobre lo claro
  float halo = exp(min(f,0.)*mix(24.,60.,esClaro));
  fondo = mix(fondo+tinte*halo*(.10+.20*golpe), fondo*(1.-halo*.24), esClaro);
  vec2 g = vec2(F(q+vec2(e,0.))-F(q-vec2(e,0.)), F(q+vec2(0.,e))-F(q-vec2(0.,e)))/(2.*e);
  float a = smoothstep(-.7,.7,f/max(length(g)*unidad,1e-6));
  if (a > 0.) {
    vec3 N = normalize(vec3(-g*.5, sqrt(max(f,0.))*.92+.003)), R = reflect(vec3(0.,0.,-1.), N);
    vec3 c = estudio(R); float fr = pow(1.-N.z, 2.2);
    // La portada de la escena se refleja en el metal
    if (fotoCant.y+lente > .01) c += textureLod(fotoB, R.xy*vec2(.5,-.5)+.5, 3.5).rgb*(.55-.2*lente)*(1.-fr);
    vec3 aceite = .5+.5*cos(6.2831*(vec3(.0,.33,.62)+fr*1.15+q.x*.22+t*.03));
    c = mix(c, c*.55+aceite*(.25+.75*tinte)*.8, fr*.6);
    // Lente: la portada, vista a través de la gota
    if (lente > .01) {
      vec2 l = gira((q-posB.xy)/posB.z, posB.w)-N.xy*.10; vec2 v = vec2(l.x,-l.y)/.98+.5;
      float ve = smoothstep(.10,.42,N.z)*lente*step(0.,v.x)*step(v.x,1.)*step(0.,v.y)*step(v.y,1.);
      c = mix(c, textureLod(fotoB, v, 0.).rgb*1.02+c*.16, ve);
    }
    c += vec3(.85,.82,1.)*pow(max(dot(N,normalize(vec3(-.45,.72,.55))),0.),60.)*1.25;
    c *= 1.+.28*golpe; c = c/(1.+.18*c); c = pow(max(c,0.),vec3(.82));
    fondo = mix(fondo, c, a);
  }
  float ruido = fract(sin(dot(px,vec2(12.9898,78.233)))*43758.5453)-.5; // sin bandas en los degradados
  sale = vec4(fondo+ruido/255., 1.);
}`;

  class Metal {
    constructor(lienzo, tam, opciones = {}) {
      const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: Boolean(opciones.conservar) });
      if (!gl) throw new Error('Sin WebGL 2');
      this.lienzo = lienzo;
      this.gl = gl;
      this.tam = tam;
      this.formas = new WeakMap();
      this.fotos = new WeakMap();
      const prog = gl.createProgram();
      [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]].forEach(([tipo, fuente]) => {
        const s = gl.createShader(tipo);
        gl.shaderSource(s, fuente);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || 'sombreador');
        gl.attachShader(prog, s);
      });
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'enlace');
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this.u = new Proxy({}, { get: (o, n) => (o[n] ??= gl.getUniformLocation(prog, n)) });
      ['campoA', 'campoB', 'fotoA', 'fotoB'].forEach((n, i) => gl.uniform1i(this.u[n], i));
      gl.uniform2f(this.u.tam, tam[0], tam[1]);
      this.nada = this.textura(null, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])));
    }

    textura(guardada, llenar, mipmap = false) {
      if (guardada) return guardada;
      const { gl } = this;
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      llenar();
      if (mipmap) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    }

    deForma(f) {
      if (!f) return this.nada;
      const { gl } = this;
      const tex = this.textura(this.formas.get(f), () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, this.tam[0], this.tam[1], 0, gl.RED, gl.FLOAT, f.campo));
      this.formas.set(f, tex);
      return tex;
    }

    deFoto(f) {
      if (!f) return this.nada;
      const { gl } = this;
      const tex = this.textura(this.fotos.get(f), () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, f.lienzo), true);
      this.fotos.set(f, tex);
      return tex;
    }

    // e: { A, B, posA, posB, mezcla, fondoA, fondoB, corte, gotas, … }
    pintar(e) {
      const { gl, u, lienzo } = this;
      gl.viewport(0, 0, lienzo.width, lienzo.height);
      [this.deForma(e.A), this.deForma(e.B), this.deFoto(e.fondoA.foto), this.deFoto(e.fondoB.foto)].forEach((tex, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tex);
      });
      gl.uniform2f(u.res, lienzo.width, lienzo.height);
      gl.uniform2f(u.mira, e.mira?.[0] || 0, e.mira?.[1] || 0);
      gl.uniform4fv(u.posA, e.posA);
      gl.uniform4fv(u.posB, e.posB);
      gl.uniform3fv(u.fondoA, rgb(e.fondoA.color));
      gl.uniform3fv(u.fondoB, rgb(e.fondoB.color));
      gl.uniform3fv(u.tinte, e.tinte);
      gl.uniform2f(u.fotoCant, e.fondoA.cantidad || 0, e.fondoB.cantidad || 0);
      gl.uniform3fv(u['gotas[0]'], e.gotas);
      const pies = new Float32Array(10).fill(9);
      pies.set((e.B?.pies || []).slice(0, 10));
      gl.uniform2fv(u['pies[0]'], pies);
      const sueltos = { t: e.t, golpe: e.golpe, derretir: e.derretir, mezcla: e.mezcla, unidad: e.unidad / lienzo.width, corte: e.corte, hayA: e.A ? 1 : 0, hayB: e.B ? 1 : 0, lente: e.fondoB.foto ? e.lente : 0, chorros: e.chorros, claroA: claro(e.fondoA.color) ? 1 : 0, claroB: claro(e.fondoB.color) ? 1 : 0 };
      Object.entries(sueltos).forEach(([n, v]) => gl.uniform1f(u[n], v));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    soltar() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  }

  /* ---------- Formas: se dibujan en blanco y el taller las infla ---------- */
  function fragua(src, tam) {
    const [W, H] = tam;
    let obrero = null;
    try { obrero = new Worker(src); } catch { /* sin trabajadores: aquí mismo */ }
    const pedidos = new Map();
    const hechas = new Map();
    // Lo que hace falta ya pasa delante de lo que se va adelantando
    let cola = [];
    let ocupado = false;
    let n = 0;
    const seguir = () => {
      if (ocupado || !cola.length || !obrero) return;
      ocupado = true;
      const id = cola.shift();
      const { mascara, redondeo, pasadas } = pedidos.get(id);
      obrero.postMessage({ id, mascara, W, H, redondeo, pasadas });
    };
    const caer = () => {
      obrero?.terminate();
      obrero = null;
      pedidos.forEach((p) => p.resolver(inflar(p.mascara, W, H, p.redondeo, p.pasadas)));
      pedidos.clear();
    };
    if (obrero) {
      obrero.onmessage = ({ data }) => { pedidos.get(data.id)?.resolver({ campo: data.campo, pies: data.pies }); pedidos.delete(data.id); ocupado = false; seguir(); };
      obrero.onerror = (e) => { e.preventDefault?.(); caer(); };
    }
    return {
      // pintor(ctx, W, H) dibuja la forma; devuelve false si no queda bien en metal
      forma(clave, pintor, { redondeo = 3, pasadas = 2 } = {}) {
        const urgente = !this.adelantar;
        if (hechas.has(clave)) {
          const id = cola.find((k) => pedidos.get(k).clave === clave);
          if (urgente && id) cola = [id, ...cola.filter((k) => k !== id)];
          return hechas.get(clave);
        }
        const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
        const x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = '#fff';
        x.strokeStyle = '#fff';
        x.lineCap = 'round';
        x.lineJoin = 'round';
        const p = new Promise((resolver) => {
          if (pintor(x, W, H) === false) { resolver(null); return; }
          const d = x.getImageData(0, 0, W, H).data;
          const mascara = new Uint8Array(W * H);
          for (let i = 0; i < mascara.length; i++) mascara[i] = d[i * 4 + 3];
          const id = ++n;
          if (!obrero) { setTimeout(() => resolver(inflar(mascara, W, H, redondeo, pasadas)), 0); return; }
          pedidos.set(id, { clave, resolver, mascara, redondeo, pasadas });
          cola[urgente ? 'unshift' : 'push'](id);
          seguir();
        });
        hechas.set(clave, p);
        return p;
      },
      adelantar: false,
      cerrar() { obrero?.terminate(); obrero = null; cola = []; pedidos.clear(); }
    };
  }

  // Texto lo más grande que quepa, en una a cuatro líneas
  const pintarTexto = (texto, { minimo = 0.1, lineas = 4, margen = 0.95 } = {}) => (x, W, H) => {
    const palabras = String(texto).trim().split(/\s+/);
    let mejor = null;
    const probar = (trozos) => {
      x.font = `800 100px ${FUENTE}`;
      const ancho = Math.max(...trozos.map((l) => x.measureText(l).width)) * 0.97;
      const px = Math.min((W * margen * 100) / ancho, (H * margen) / (trozos.length * 0.98));
      if (!mejor || px > mejor.px * 1.04) mejor = { px, trozos };
    };
    const partir = (i, trozos) => {
      if (i >= palabras.length) { probar(trozos); return; }
      if (trozos.length >= Math.min(lineas, 4)) return;
      for (let j = i + 1; j <= palabras.length; j++) partir(j, [...trozos, palabras.slice(i, j).join(' ')]);
    };
    if (palabras.length > 7) return false;
    partir(0, []);
    if (!mejor || mejor.px / H < minimo) return false;
    const { px, trozos } = mejor;
    x.font = `800 ${px}px ${FUENTE}`;
    x.textAlign = 'center';
    if ('letterSpacing' in x) x.letterSpacing = `${px * (px / H > 0.3 ? -0.03 : 0.02)}px`;
    const m = x.measureText('H');
    const alto = m.actualBoundingBoxAscent;
    const salto = px * 0.98;
    trozos.forEach((l, i) => x.fillText(l, W / 2, H / 2 + alto / 2 + (i - (trozos.length - 1) / 2) * salto));
    return true;
  };

  const disco = (radio) => (x, W, H) => { x.beginPath(); x.arc(W / 2, H / 2, radio * H, 0, 7); x.fill(); };

  // Todos los días del año, uno por uno, de enero a diciembre
  const diasDe = (d) => {
    const dias = [];
    for (let f = new Date(d.year, 0, 1, 12); f.getFullYear() === d.year; f.setDate(f.getDate() + 1)) {
      dias.push(d.days.get(`${d.year}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`) || 0);
    }
    return dias;
  };

  // Una gota por día, más gorda cuanto más sonó; los días sin música dejan su hueco
  const pintarCalendario = (d) => (x, W, H) => {
    const dias = diasDe(d);
    const max = Math.max(...dias, 1);
    const columnas = Math.ceil(Math.sqrt((dias.length * W) / H));
    const paso = Math.min((W * 0.97) / columnas, (H * 0.97) / Math.ceil(dias.length / columnas));
    const filas = Math.ceil(dias.length / columnas);
    dias.forEach((v, i) => {
      if (v <= 0) return;
      x.beginPath();
      x.arc(W / 2 + ((i % columnas) - (columnas - 1) / 2) * paso, H / 2 + (Math.floor(i / columnas) - (filas - 1) / 2) * paso, paso * (0.2 + 0.3 * Math.sqrt(v / max)), 0, 7);
      x.fill();
    });
  };

  // El reloj: 24 rayos
  const pintarReloj = (d) => (x, W, H) => {
    const max = Math.max(...d.hours, 1);
    x.lineWidth = H * 0.034;
    d.hours.forEach((v, h) => {
      const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
      const [r0, r1] = [H * 0.17, H * (0.2 + 0.27 * Math.sqrt(v / max))];
      x.beginPath();
      x.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0);
      x.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1);
      x.stroke();
    });
    x.beginPath();
    x.arc(W / 2, H / 2, H * 0.17, 0, 7);
    x.lineWidth = H * 0.03;
    x.stroke();
  };

  // La escultura: el contorno son los días del año, de enero (arriba) a diciembre
  const pintarEscultura = (d) => (x, W, H) => {
    const dias = diasDe(d);
    const n = dias.length;
    const media = dias.map((_, i) => [-2, -1, 0, 1, 2].reduce((s, k) => s + dias[(i + k + n) % n] * [0.09, 0.22, 0.38, 0.22, 0.09][k + 2], 0));
    const max = Math.max(...media, 1);
    x.beginPath();
    media.forEach((v, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const r = H * (0.235 + 0.245 * (v / max) ** 0.75);
      x[i ? 'lineTo' : 'moveTo'](W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
    });
    x.closePath();
    x.moveTo(W / 2 + H * 0.115, H / 2);
    x.arc(W / 2, H / 2, H * 0.115, 0, 7, true);
    x.fill('evenodd');
  };

  const pintarIcono = (d) => (x, W, H) => {
    const k = (H * 0.92) / 24;
    x.translate(W / 2 - 12 * k, H / 2 - 12 * k);
    x.scale(k, k);
    x.fill(new Path2D(d), 'evenodd');
  };

  /* ---------- Portadas ---------- */
  function portadas(url) {
    const hechas = new Map();
    return (pista) => {
      const src = pista && url(pista);
      if (!src) return Promise.resolve(null);
      if (!hechas.has(src)) {
        hechas.set(src, new Promise((listo) => {
          const im = new Image();
          const reloj = setTimeout(() => listo(null), 9000);
          if (new URL(src, location.href).origin !== location.origin && !/^(data|blob):/.test(src)) im.crossOrigin = 'anonymous';
          im.onerror = () => { clearTimeout(reloj); listo(null); };
          im.onload = () => {
            clearTimeout(reloj);
            try {
              const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
              const x = c.getContext('2d');
              const l = Math.min(im.naturalWidth, im.naturalHeight);
              x.drawImage(im, (im.naturalWidth - l) / 2, (im.naturalHeight - l) / 2, l, l, 0, 0, 512, 512);
              // Color de la portada: la media, pesando más lo vivo, llevada a un tono oscuro con cuerpo
              const mini = Object.assign(document.createElement('canvas'), { width: 16, height: 16 });
              const mx = mini.getContext('2d');
              mx.drawImage(c, 0, 0, 16, 16);
              const p = mx.getImageData(0, 0, 16, 16).data;
              const s = [0, 0, 0, 0];
              for (let i = 0; i < p.length; i += 4) {
                const peso = 0.05 + (Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2])) / 255;
                for (let k = 0; k < 3; k++) s[k] += p[i + k] * peso;
                s[3] += peso;
              }
              const v = s.slice(0, 3).map((n) => n / s[3]);
              const tope = Math.max(...v, 1);
              const vivo = v.map((n) => (n / tope) ** 1.5);
              const hex = (f) => `#${vivo.map((n) => Math.round(limitar(n * f) * 255).toString(16).padStart(2, '0')).join('')}`;
              listo({ lienzo: c, color: hex(0.36), tinte: vivo.map((n) => 0.25 + 0.75 * n) });
            } catch { listo(null); }
          };
          im.src = src;
        }));
      }
      return hechas.get(src);
    };
  }

  /* ---------- Golpes y gotas que suenan (sintetizados) ---------- */
  function efectos() {
    let ctx = null;
    let salida = null;
    const abrir = () => {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC();
        salida = ctx.createGain();
        salida.gain.value = 0.5;
        salida.connect(ctx.destination);
      } catch { ctx = null; }
    };
    const tono = (de, a, dura, fuerza, tipo = 'sine', espera = 0) => {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + espera;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = tipo;
      o.frequency.setValueAtTime(de, t);
      o.frequency.exponentialRampToValueAtTime(a, t + dura);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(fuerza, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      o.connect(g).connect(salida);
      o.start(t);
      o.stop(t + dura + 0.05);
    };
    const aire = (dura, de, a, fuerza, sube) => {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dura), ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      s.buffer = b;
      f.type = 'bandpass';
      f.Q.value = 1.4;
      f.frequency.setValueAtTime(de, t);
      f.frequency.exponentialRampToValueAtTime(a, t + dura);
      g.gain.setValueAtTime(sube ? 0.0001 : fuerza, t);
      g.gain.exponentialRampToValueAtTime(sube ? fuerza : 0.0001, t + dura * 0.96);
      g.gain.linearRampToValueAtTime(0, t + dura);
      s.connect(f).connect(g).connect(salida);
      s.start(t);
    };
    return {
      abrir,
      mudo(si) { if (salida) salida.gain.value = si ? 0 : 0.5; },
      golpe(f = 1) { tono(130, 36, 0.9, 0.75 * f); aire(0.25, 2400, 300, 0.16 * f, false); },
      gota(f = 1) { const n = 380 + Math.random() * 320; tono(n, n * 2.3, 0.11, 0.2 * f); },
      latido() { tono(74, 40, 0.24, 0.7); tono(66, 36, 0.26, 0.5, 'sine', 0.22); },
      subida(s) { aire(s, 240, 5200, 0.13, true); tono(70, 280, s, 0.09, 'triangle'); },
      cerrar() { ctx?.close().catch(() => {}); ctx = null; }
    };
  }

  /* ---------- La película ---------- */
  function abrir(api) {
    const d = api.datos;
    const T = TEXTOS[api.idioma] || TEXTOS.es;
    const num = (n) => Math.round(n).toLocaleString(api.locale);
    const vertical = innerHeight > innerWidth * 1.05;
    const bajito = !vertical && innerHeight < 480; // teléfono tumbado: letras a la izquierda, metal a la derecha
    const tam = vertical ? [512, 512] : [768, 452];
    const crear = (tag, clase, texto) => { const n = document.createElement(tag); if (clase) n.className = clase; if (texto !== undefined && texto !== null) n.textContent = texto; return n; };

    const el = crear('dialog', 'ano');
    el.setAttribute('aria-label', T.titulo);
    el.setAttribute('translate', 'no'); // los textos ya van en su idioma
    el.tabIndex = -1;
    const lienzo = crear('canvas', 'ano-metal');
    lienzo.setAttribute('aria-hidden', 'true');
    const escenario = crear('div', 'ano-escena');
    escenario.setAttribute('aria-live', 'polite');
    const barra = crear('div', 'ano-barra');
    barra.setAttribute('role', 'img');
    const util = crear('div', 'ano-util');
    const icono = (d2) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d2); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return s; };
    const boton = (clase, etiqueta, dibujo, al) => { const b = crear('button', clase); b.type = 'button'; b.setAttribute('aria-label', etiqueta); if (dibujo) b.append(icono(api.icono(dibujo))); b.addEventListener('click', al); return b; };
    const cambiarIcono = (b, nombre, etiqueta) => { b.replaceChildren(icono(api.icono(nombre))); b.setAttribute('aria-label', etiqueta); };

    const S = {
      A: null, B: null, posA: [0, 0, 1, 0], posB: [0, 0, 1, 0], metaB: [0, 0, 1, 0], mezcla: 1, mezclaS: 1, derretir: 0, lente: 0, metaLente: 0,
      fondoA: { color: '#000000' }, fondoB: { color: '#000000' }, corte: 1, corteS: 0.9, tinte: [0.62, 0.5, 1], metaTinte: [0.62, 0.5, 1],
      golpe: 0, impulso: 0, mira: [0, 0], metaMira: [0, 0], chorros: 0, metaChorros: 1, giro: 0, vGiro: 0, vBase: 0, t: 0, turno: 0
    };
    const gotas = Array.from({ length: GOTAS }, (_, i) => ({ x: 0, y: 2, vx: 0, vy: 0, r: 0.018 + 0.026 * ((i * 0.618) % 1), i }));
    const dedo = { x: 0, y: 0, dentro: 0, baja: false, ultimo: 0, angulo: null };
    let modoGotas = 'orbita';
    let indice = -1;
    let te = 0;
    let pausado = false;
    let conSonido = true;
    let cerrado = false;
    let cuadro = 0;
    let antes = 0;
    let finura = api.modesto ? 0.4 : 1; // sin tarjeta gráfica se empieza con menos resolución
    const calma = Boolean(api.calma);
    let lentos = 0;
    let pasos = [];
    let caja = null;

    const metal = new Metal(lienzo, tam);
    const taller = fragua(api.src, tam);
    const foto = portadas(api.portada);
    const fx = efectos();

    /* Medidas: el dibujo de cada forma mide 1 de alto; aquí se decide cuánto ocupa en la pantalla */
    let ancho = 1; // unidades a lo ancho
    let alto = 1;
    const medir = () => {
      const w = el.clientWidth || innerWidth;
      const h = el.clientHeight || innerHeight;
      const u = vertical ? Math.max(1.07 / w, 1.5 / h) : Math.max(1.22 / h, 1.78 / w);
      ancho = u * w;
      alto = u * h;
      const dpr = Math.min(devicePixelRatio || 1, w > 900 ? 1.5 : 2) * finura;
      lienzo.width = Math.round(w * dpr);
      lienzo.height = Math.round(h * dpr);
    };
    const mundo = (e) => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width - 0.5) * ancho, (0.5 - (e.clientY - r.top) / r.height) * alto]; };

    /* Lo que saben hacer las escenas */
    const CENTRO = vertical ? [0, 0.12, 1] : bajito ? [0.44, -0.02, 0.72] : [0, 0.02, 0.7];
    const poner = (promesa, { x = CENTRO[0], y = CENTRO[1], s = CENTRO[2], dura = 1.1, lente = 0, chorros = 1, giro = 0, vGiro = 0 } = {}) => {
      const turno = ++S.turno;
      return Promise.resolve(promesa).then((f) => {
        if (turno !== S.turno || cerrado) return f;
        // A mitad de un cambio, manda la forma que más se ve
        if (S.mezcla > 0.5 || !S.A) { S.A = S.B; S.posA = [...S.posB]; }
        S.B = f;
        S.posB = [x, y, s, giro];
        S.metaB = [x, y, s, giro];
        S.giro = giro;
        S.vGiro = 0;
        S.vBase = vGiro;
        S.mezcla = 0;
        S.mezclaS = dura;
        S.metaLente = lente;
        S.metaChorros = chorros;
        return f;
      });
    };
    const fondo = (color, { foto: f = null, cantidad = 0, dura = 0.9, tinte = null } = {}) => {
      if (S.corte > 0.5) S.fondoA = S.fondoB;
      S.fondoB = { color, foto: f, cantidad };
      S.corte = 0;
      S.corteS = dura;
      const c = rgb(color);
      const tope = Math.max(...c, 0.001);
      S.metaTinte = tinte || (tope < 0.02 || Math.min(...c) / tope > 0.85 ? [0.62, 0.5, 1] : c.map((n) => 0.18 + 0.82 * (n / tope)));
      el.classList.toggle('es-claro', claro(color));
    };
    const golpear = (f = 1, vibra = 18) => { S.impulso = Math.max(S.impulso, calma ? f * 0.25 : f); fx.golpe(f); if (vibra) api.haptic(vibra); };
    const estallar = (fuerza = 1) => !calma && gotas.forEach((g) => {
      const a = g.i * 2.4 + Math.random();
      g.x = S.posB[0] + Math.cos(a) * 0.05;
      g.y = S.posB[1] + Math.sin(a) * 0.05;
      g.vx = Math.cos(a) * (0.9 + Math.random()) * fuerza;
      g.vy = Math.sin(a) * (0.9 + Math.random()) * fuerza;
    });
    const ver = (n) => caja?.classList.add(`p${n}`);
    // Lo que el metal escribe, para el lector de pantalla
    const decir = (texto) => caja?.append(crear('p', 'ano-oculto', texto));

    /* Piezas de texto: cada línea sale de detrás de un borde cuando llega su paso */
    const linea = (clase, texto, paso = 1, retraso = 0) => {
      const n = crear('p', `ano-l ${clase}`);
      n.dataset.p = paso;
      n.style.setProperty('--r', `${retraso}s`);
      n.append(crear('span', '', texto));
      return n;
    };
    const zona = (clase, ...hijos) => { const z = crear('div', `ano-z ${clase}`); z.append(...hijos); return z; };
    const T_ = (tr) => api.titulo(tr);
    const A_ = (tr) => api.artista(tr);

    /* ---------- Datos listos para enseñar ---------- */
    const mins = d.total / 60;
    const cancion = (i) => d.songs[Math.min(i, d.songs.length - 1)].track;
    const art = d.artists[0];
    const genero = d.genres[0] ? api.t(d.genres[0][0]) : '';
    const fechaDe = (dia, o) => new Date(`${dia}T12:00:00`).toLocaleDateString(api.locale, o);
    const pistaGenero = (d.songs.find((s) => s.track.generos[0] === d.genres[0]?.[0]) || d.songs[0]).track;
    const franja = d.topHour < 6 ? 'madrugada' : d.topHour < 12 ? 'manana' : d.topHour < 18 ? 'tarde' : d.topHour < 22 ? 'atardecer' : 'noche';
    const COLOR_HORA = { madrugada: '#0a0b3d', manana: '#ffb340', tarde: '#1f7fe0', atardecer: '#c2185b', noche: '#1c0b4a' };
    const GENEROS = [[/reggaet|latino|cumbia|salsa|bachata|brasil|mexicano/i, '#e8481c'], [/rock|metal|punk|emo/i, '#a50f27'], [/hip hop|trap/i, '#ffb340'], [/house|electr|dance|club|hardtekk|hyper|synth/i, '#173fb4'], [/r&b|soul|jazz|blues|bolero|lo-fi/i, '#5a1746'], [/indie|dream|psico|alterna|folk/i, '#0f5c43']];
    const colorGenero = GENEROS.find(([r]) => r.test(d.genres[0]?.[0] || ''))?.[1] || '#7a3cff';

    /* ---------- Formas de esta persona (se van haciendo mientras se ve la portada) ---------- */
    const F = {
      ano: () => taller.forma('ano', pintarTexto(vertical ? String(d.year).replace(/^(..)(..)$/, '$1 $2') : String(d.year))),
      min: (k = 1) => taller.forma(`min${k}`, pintarTexto(num(mins * k), { minimo: 0.05 })),
      disco: () => taller.forma('disco', disco(0.4), { redondeo: 0 }),
      gota: () => taller.forma('gota', disco(0.12), { redondeo: 0 }),
      dias: () => taller.forma('dias', pintarCalendario(d), { redondeo: 0, pasadas: 1 }),
      racha: () => taller.forma('racha', pintarTexto(num(d.streak), { margen: 0.8 })),
      reloj: () => taller.forma('reloj', pintarReloj(d), { redondeo: 1 }),
      record: () => taller.forma('record', pintarTexto(String(Number(d.topDay.slice(8))), { margen: 0.86 })),
      genero: () => taller.forma('genero', pintarTexto(genero, { minimo: 0.08 })),
      artista: () => taller.forma('artista', pintarTexto(art.name, { minimo: 0.12 })),
      numero: (n) => taller.forma(`n${n}`, pintarTexto(String(n), { margen: 0.8 })),
      perso: () => taller.forma('perso', pintarIcono(d.arquetipo.id === 'fiel' ? 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54z' : api.icono(d.arquetipo.icon))),
      escultura: () => taller.forma('escultura', pintarEscultura(d), { redondeo: 1 }),
      barras: () => taller.forma('barras', (x, W, H) => {
        const lista = d.artists.slice(0, 5);
        x.lineWidth = H * 0.075;
        lista.forEach((a, i) => {
          const y = H * (0.135 + i * 0.19);
          const largo = (W - H * 0.16) * (0.12 + 0.88 * (a.secs / lista[0].secs));
          x.beginPath();
          x.moveTo(H * 0.07, y);
          x.lineTo(H * 0.07 + largo, y);
          x.stroke();
        });
      }, { redondeo: 0 })
    };

    /* ---------- Las escenas ----------
       dura: segundos (0 = espera a que se toque algo) · pasos: [segundo, qué pasa] */
    const E = [];
    const escena = (e) => E.push(e);

    escena({ id: 'portada', dura: 0, montar: () => [
      zona('arriba', linea('grande', T.titulo, 1)),
      zona('abajo', linea('lead', T.portada(num(mins)), 1, 0.25), (() => { const b = crear('button', 'ano-boton lleno empezar', T.empezar); b.type = 'button'; b.addEventListener('click', empezar); return b; })(), linea('chica', T.pista, 1, 0.5))
    ], pasos: [[0, () => { fondo('#000000', { dura: 0.01 }); poner(F.ano(), { dura: 2.2 }); ver(1); }]] });

    escena({ id: 'minutos', dura: 11, pista: cancion(2), montar: () => [
      zona('arriba', linea('media', T.escuchaste, 1)),
      zona('abajo', linea('grande', T.minutos, 2), linea('lead', mins >= 1440 ? T.dias(new Intl.NumberFormat(api.locale, { maximumFractionDigits: 1 }).format(mins / 1440)) : T.horas(num(mins / 60)), 3))
    ], pasos: [
      [0, () => { fondo('#1c0b4a'); ver(1); golpear(1, 30); modoGotas = 'lluvia'; poner(F.min(0.07), { dura: 0.7 }); }],
      ...[0.21, 0.46, 0.74, 0.92].map((k, i) => [0.95 + i * 0.42, () => { poner(F.min(k), { dura: 0.36 }); fx.gota(); }]),
      [2.75, () => { decir(num(mins)); poner(F.min(), { dura: 0.5 }); golpear(1.2, 40); estallar(1); modoGotas = 'orbita'; ver(2); }],
      [5.4, () => { ver(3); fx.gota(); }]
    ] });

    if (d.firstTrack) escena({ id: 'primera', dura: 10, pista: d.firstTrack, montar: () => [
      zona('arriba', linea('media', fechaDe(d.firstDay, { day: 'numeric', month: 'long' }), 1), linea('chica', T.primera, 1, 0.12)),
      zona('abajo', linea('titular', T_(d.firstTrack), 2), linea('lead', A_(d.firstTrack), 2, 0.12), linea('chica', T.primeraFin, 3))
    ], pasos: [
      [0, () => { ver(1); foto(d.firstTrack).then((f) => { if (E[indice]?.id === 'primera') fondo('#dcd9e8', { foto: f, cantidad: 0 }); }); poner(F.gota(), { dura: 0.8 }); }],
      [1.5, () => { poner(F.disco(), { dura: 1.2, lente: 1, vGiro: 0.05, chorros: 0.7 }); golpear(0.8); ver(2); }],
      [5, () => ver(3)]
    ] });

    escena({ id: 'dias', dura: 12.5, pista: d.firstTrack || cancion(2), montar: () => [
      zona('arriba', linea('media', T.dia, 1)),
      zona('abajo', linea('titular solo2', T.diasCon(d.activeDays), 2), linea('titular', T.racha(d.streak), 3), linea('lead', T.rachaFin, 3, 0.15))
    ], pasos: [
      [0, () => { fondo('#000000'); ver(1); modoGotas = 'lluvia'; poner(F.dias(), { dura: 2.4, chorros: 0, s: vertical ? 1 : 0.72 }); }],
      ...[0.4, 0.7, 0.9, 1.2, 1.35, 1.6, 1.9].map((s) => [s, () => fx.gota(0.6)]),
      [2.6, () => { modoGotas = 'fuera'; ver(2); }],
      [6.6, () => { decir(num(d.streak)); poner(F.racha(), { dura: 0.9 }); golpear(1); modoGotas = 'orbita'; estallar(0.8); caja.classList.add('sin2'); ver(3); }]
    ] });

    escena({ id: 'hora', dura: 9.5, pista: cancion(3), montar: () => [
      zona('arriba', linea('media', T.hora, 1)),
      zona('abajo', linea('grande', new Date(2026, 0, 1, d.topHour).toLocaleTimeString(api.locale, { hour: 'numeric', minute: '2-digit' }), 2), linea('lead', T.franja[franja], 2, 0.15), linea('chica', T.diaSemana(new Date(2026, 1, 1 + d.topWeekday, 12).toLocaleDateString(api.locale, { weekday: 'long' })), 3))
    ], pasos: [
      [0, () => { fondo(COLOR_HORA[franja]); ver(1); poner(F.reloj(), { dura: 1.3, chorros: 0.5, giro: 3, vGiro: 0 }); S.vGiro = 0; }],
      [0.05, () => { fx.subida(1.6); }],
      [1.7, () => { golpear(0.9); ver(2); S.vBase = 0.1; }],
      [4.8, () => ver(3)]
    ] });

    escena({ id: 'record', dura: 9.5, pista: d.topDayTrack || cancion(3), montar: () => [
      zona('arriba', linea('media', T.record, 1)),
      zona('abajo', linea('grande', fechaDe(d.topDay, { month: 'long' }), 2), linea('lead', T.recordMin(num(d.topDaySecs / 60)), 2, 0.15), ...(d.topDayTrack ? [linea('chica', T.recordTema(T_(d.topDayTrack), A_(d.topDayTrack)), 3)] : []))
    ], pasos: [
      [0, () => { fondo('#a50f27'); ver(1); poner(F.gota(), { dura: 0.6 }); }],
      ...[0.5, 0.8, 1.05, 1.25, 1.4].map((s, i) => [s, () => { S.impulso = Math.max(S.impulso, 0.4 + i * 0.12); fx.gota(); }]),
      [1.7, () => { decir(fechaDe(d.topDay, { day: 'numeric', month: 'long' })); poner(F.record(), { dura: 0.55 }); golpear(1.2, 40); estallar(1.2); ver(2); }],
      [4.8, () => ver(3)]
    ] });

    if (genero) escena({ id: 'genero', dura: 11, pista: pistaGenero, montar: () => {
      const max = d.genres[0][1];
      const lista = crear('div', 'ano-generos');
      d.genres.slice(1, 5).forEach(([g, s], i) => { const l = linea('', api.t(g), 3, i * 0.12); l.style.setProperty('--k', (0.62 + 0.55 * (s / max)).toFixed(2)); lista.append(l); });
      const nombre = linea('grande sinmetal', genero, 2);
      nombre.hidden = true;
      return [zona('arriba', linea('media', T.genero, 1)), zona('abajo', nombre, lista, linea('chica', T.generoFin(d.genresExplored), 4))];
    }, pasos: [
      [0, () => { fondo(colorGenero); ver(1); poner(F.gota(), { dura: 0.5 }); fx.subida(1.1); }],
      [1.2, () => { decir(genero); poner(F.genero().then((f) => { if (!f) sinMetal(); return f || F.disco(); }), { dura: 0.7, chorros: 0.6 }); golpear(1.2, 40); estallar(1.3); ver(2); }],
      [3.8, () => ver(3)],
      [6.8, () => ver(4)]
    ] });

    if (art) escena({ id: 'artista', dura: 14, pista: art.songs[0], montar: () => {
      const nombre = linea('grande sinmetal', art.name, 3);
      nombre.hidden = true;
      return [zona('arriba', linea('media solo1', T.artistaAntes, 1), linea('media', T.artista, 3)), zona('abajo', nombre, linea('lead', T.artistaFin(num(art.secs / 60), art.songs.length), 4))];
    }, pasos: [
      [0, () => { fondo('#000000'); ver(1); foto(art.songs[0]).then((f) => { if (f && E[indice]?.id === 'artista') { S.fondoB = { ...S.fondoB, foto: f, cantidad: 0 }; } }); poner(F.disco(), { dura: 1.6, lente: 0, vGiro: 0.04, chorros: 1 }); }],
      [2.2, () => { S.metaLente = 0.55; fx.latido(); }],
      [3.2, () => { S.metaLente = 1; fx.latido(); fx.subida(1.5); }],
      [4.8, () => {
        foto(art.songs[0]).then((f) => { if (E[indice]?.id === 'artista') fondo(f?.color || '#1c0b4a', { foto: f, cantidad: f ? 1 : 0, tinte: f?.tinte }); });
        decir(art.name);
        poner(F.artista().then((f) => { if (!f) sinMetal(); return f || F.disco(); }), { dura: 0.75, chorros: 0.6 });
        golpear(1.4, [40, 40, 60]);
        estallar(1.6);
        caja.classList.add('sin1');
        ver(3);
      }],
      [7.6, () => ver(4)]
    ] });

    if (d.artists.length >= 3) escena({ id: 'cinco', dura: 10, pista: art.songs[0], montar: () => {
      const z = crear('div', 'ano-barras');
      const lista = d.artists.slice(0, 5);
      const y0 = CENTRO[1] - (vertical ? 0.15 : 0.08);
      const s = vertical ? 1 : bajito ? 0.72 : 0.8;
      z.style.setProperty('--x', `${50 + (CENTRO[0] / ancho) * 100}%`);
      z.style.setProperty('--ancho', `${(((tam[0] / tam[1]) * s) / ancho) * 100}%`);
      z.style.setProperty('--alto', `${(s / alto) * 100}%`);
      z.style.setProperty('--arriba', `${(0.5 - (y0 + s / 2) / alto) * 100}%`);
      lista.forEach((a, i) => {
        const l = linea('', '', 1, 0.5 + i * 0.16);
        l.style.top = `${(0.135 + i * 0.19 - 0.05) * 100}%`;
        l.firstChild.append(crear('b', '', a.name), crear('small', '', `${num(a.secs / 60)} ${T.min}`));
        z.append(l);
      });
      return [zona('arriba', linea('media', T.cinco, 1)), z];
    }, pasos: [
      [0, () => { fondo('#dcd9e8'); ver(1); modoGotas = 'fuera'; poner(F.barras(), { dura: 1.5, y: CENTRO[1] - (vertical ? 0.15 : 0.08), s: vertical ? 1 : bajito ? 0.72 : 0.8, chorros: 0 }); golpear(0.6); }]
    ] });

    if (d.songs.length >= 4) escena({ id: 'adivina', dura: 16, pista: cancion(4), montar: () => {
      const tres = [d.songs[0], d.songs[1], d.songs[2 + (d.songs.length % 2)]].map((s) => s.track);
      // Orden fijo para cada persona, pero que no delate a la primera
      const vuelta = Math.round(d.total) % 3;
      const filas = [...tres.slice(vuelta), ...tres.slice(0, vuelta)];
      const z = crear('div', 'ano-opciones');
      filas.forEach((tr, i) => {
        const b = crear('button', 'ano-opcion');
        b.type = 'button';
        b.style.setProperty('--r', `${0.5 + i * 0.12}s`);
        const im = crear('img');
        im.alt = '';
        im.src = api.portada(tr);
        b.append(im, crear('b', '', T_(tr)), crear('small', '', A_(tr)));
        b.addEventListener('click', () => {
          if (caja.classList.contains('p2')) return;
          const bien = tr === d.songs[0].track;
          b.classList.add('elegida');
          respuesta.firstChild.textContent = bien ? T.acierto : T.fallo;
          golpear(bien ? 1.2 : 0.6, bien ? [20, 40, 60] : 20);
          if (bien) estallar(1.6);
          ver(2);
          te = Math.max(te, 13.6);
        });
        z.append(b);
      });
      const respuesta = linea('titular', T.sinElegir, 2);
      return [zona('arriba', linea('titular', T.adivina, 1)), z, zona('abajo', respuesta)];
    }, pasos: [
      [0, () => { fondo('#b9a0ff'); ver(1); modoGotas = 'abajo'; poner(F.gota(), { dura: 0.9, x: 0, y: -alto / 2 + (vertical ? 0.62 : bajito ? -0.3 : 0.2), s: vertical ? 1.5 : 0.8, chorros: 0.6 }); }],
      [13.7, () => { if (!caja.classList.contains('p2')) ver(2); }]
    ] });

    const cuenta = d.songs.slice(1, 5).map((s, i) => ({ ...s, n: i + 2 })).reverse();
    if (cuenta.length) escena({ id: 'cuenta', dura: cuenta.length * 3.4 + 0.2, pista: cancion(1), montar: () => cuenta.map((s, i) => zona(`abajo turno t${i}`, linea('titular', T_(s.track), 0), linea('lead', A_(s.track), 0, 0.08))), pasos: cuenta.map((s, i) => [i * 3.4, () => {
      caja.dataset.turno = i;
      caja.querySelectorAll('.turno').forEach((z, k) => z.classList.toggle('ya', k === i));
      modoGotas = 'orbita';
      foto(s.track).then((f) => { if (E[indice]?.id === 'cuenta' && Number(caja.dataset.turno) === i) fondo(f?.color || ['#173fb4', '#0f5c43', '#a50f27', '#5a1746'][i], { foto: f, cantidad: f ? 1 : 0, tinte: f?.tinte, dura: 0.7 }); });
      decir(String(s.n));
      poner(F.numero(s.n), { dura: 0.6 });
      golpear(0.9 + i * 0.1, 30);
      estallar(0.9);
    }]) });

    escena({ id: 'uno', dura: 15, sin: true, montar: () => {
      const s = d.songs[0];
      return [zona('arriba', linea('media', T.uno, 2)), zona('abajo', linea('titular', T_(s.track), 2, 0.1), linea('lead', A_(s.track), 2, 0.2), linea('chica', s.plays ? T.veces(s.plays) : T.unoMin(num(s.secs / 60)), 3), linea('chica pista', T.girar, 4))];
    }, pasos: [
      [0, () => { fondo('#000000', { dura: 0.6 }); api.callar(); modoGotas = 'fuera'; poner(F.gota(), { dura: 0.9, chorros: 0 }); foto(d.songs[0].track); }],
      [1.1, () => { fx.latido(); S.impulso = 0.7; api.haptic(20); }],
      [2.1, () => { fx.latido(); S.impulso = 0.85; api.haptic(20); fx.subida(1.3); }],
      [2.6, () => { if (conSonido) api.sonar(d.songs[0].track); }],
      [3.4, () => {
        foto(d.songs[0].track).then((f) => { if (E[indice]?.id === 'uno') fondo(f?.color || '#1c0b4a', { foto: f, cantidad: f ? 0.85 : 0, tinte: f?.tinte, dura: 0.7 }); });
        poner(F.disco(), { dura: 0.5, lente: 1, vGiro: 0.55, chorros: 1 });
        modoGotas = 'orbita';
        golpear(1.8, [60, 40, 90]);
        estallar(2);
        ver(2);
      }],
      [7, () => ver(3)],
      [9, () => ver(4)]
    ] });

    escena({ id: 'perso', dura: 12.5, pista: d.songs[0].track, montar: () => [
      zona('arriba', linea('media', T.persoAntes, 1)),
      zona('abajo', linea('grande', api.t(d.arquetipo.name), 2), linea('lead', api.t(d.arquetipo.desc), 3), ...(d.rasgos?.length ? [linea('chica', T.toques(d.rasgos.map((r) => api.t(r.name).toLowerCase())), 4)] : []))
    ], pasos: [
      [0, () => { fondo('#000000'); ver(1); poner(F.gota(), { dura: 0.8, s: 1.6 }); fx.subida(2.4); }],
      [2.6, () => { fondo('#3a1d8a', { dura: 0.7 }); poner(F.perso(), { dura: 0.7, s: vertical ? 0.76 : 0.62, y: vertical ? 0.2 : CENTRO[1] }); golpear(1.4, 50); estallar(1.5); ver(2); }],
      [4.4, () => ver(3)],
      [7.8, () => ver(4)]
    ] });

    // Todo el año otra vez, en segundos: cada forma se convierte en la siguiente
    const recuerdo = [F.min, F.dias, F.reloj, F.record, ...(genero ? [F.genero] : []), ...(art ? [F.artista] : []), () => F.numero(2), F.perso];
    escena({ id: 'montaje', dura: recuerdo.length * 0.62 + 0.5, pista: d.songs[0].track, montar: () => [], pasos: [
      [0, () => { fondo('#000000', { dura: 0.5 }); modoGotas = 'orbita'; fx.subida(recuerdo.length * 0.62 + 0.3); }],
      ...recuerdo.map((f, i) => [0.1 + i * 0.62, () => { poner(f().then((x) => x || F.disco()), { dura: 0.5, chorros: 0 }); S.impulso = 0.35 + i * 0.06; fx.gota(); }])
    ] });

    escena({ id: 'forma', dura: 14, pista: d.songs[0].track, montar: () => [
      zona('arriba', linea('titular', T.forma(d.year), 1)),
      zona('abajo', linea('lead', T.formaFin, 2), linea('chica pista', T.formaPista, 3))
    ], pasos: [
      [0, () => { fondo('#1c0b4a', { dura: 0.8 }); poner(F.escultura(), { dura: 1, s: vertical ? 1 : 0.76, vGiro: 0.12, chorros: 0.6 }); golpear(1.6, [50, 40, 80]); estallar(1.8); ver(1); }],
      [2.6, () => ver(2)],
      [5, () => ver(3)]
    ] });

    escena({ id: 'final', dura: 0, pista: d.songs[0].track, montar: () => {
      const z = crear('div', 'ano-final');
      const im = crear('img', 'ano-tarjeta');
      im.alt = '';
      tarjeta().then((b) => { if (b && !cerrado) { S.tarjeta = b; S.urlTarjeta ??= URL.createObjectURL(b); im.src = S.urlTarjeta; } });
      const acc = crear('div', 'ano-acciones');
      const b = (texto, clase, al) => { const n = crear('button', `ano-boton ${clase}`, texto); n.type = 'button'; n.addEventListener('click', () => al(n)); return n; };
      if (puedeGrabar()) acc.append(b(T.video, 'lleno video', hacerVideo));
      acc.append(b(T.tarjeta, puedeGrabar() ? '' : 'lleno', () => S.tarjeta && api.compartir(S.tarjeta, `liquid-${d.year}.png`)),
        b(T.lista, '', (n) => { api.guardarLista(); n.textContent = T.listaHecha; n.disabled = true; }),
        b(T.otra, 'llano', () => ir(0)));
      z.append(im, acc);
      return [zona('arriba', linea('titular', T.fin(d.year), 1)), z];
    }, pasos: [
      [0, () => { fondo('#000000'); ver(1); modoGotas = 'orbita'; poner(F.escultura(), { dura: 1.2, s: !vertical ? 0.96 : alto < 2 ? 1.25 : 1.5, x: vertical ? 0 : centroTarjeta(), y: vertical ? 0.02 : -0.1, vGiro: 0.08, chorros: 0 }); }]
    ] });

    const centroTarjeta = () => { const im = caja.querySelector('.ano-tarjeta'); return ((im.offsetParent.offsetLeft + im.offsetLeft + im.offsetWidth / 2) / el.clientWidth - 0.5) * ancho; };
    const sinMetal = () => caja?.querySelectorAll('.sinmetal').forEach((n) => { n.hidden = false; });

    /* ---------- Tarjeta y video ---------- */
    const FOTOGRAMA = [1080, 1920];
    const tarjetaTexto = (x, texto, px, peso = 700, max = 900, fuente = FUENTE) => {
      let p = px;
      do { x.font = `${peso} ${p}px ${fuente}`; p -= 2; } while (x.measureText(texto).width > max && p > px * 0.5);
      let s = String(texto);
      while (x.measureText(s).width > max && s.length > 3) s = `${s.slice(0, -2)}…`;
      return s;
    };

    // Un segundo metal, fuera de la pantalla, para sacar fotos y video en vertical
    async function camara(w, h) {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const m = new Metal(c, tam, { conservar: true });
      const base = { posA: [0, 0, 1, 0], posB: [0, 0, 1, 0], mezcla: 1, fondoA: { color: '#000000' }, fondoB: { color: '#000000' }, corte: 1, tinte: [0.62, 0.5, 1], gotas: new Float32Array(GOTAS * 3), t: 3, golpe: 0, derretir: 0, unidad: vertical ? 1.07 : 1.8, lente: 0, chorros: 0 };
      return { c, foto: (e) => { m.pintar({ ...base, ...e }); return c; }, soltar: () => m.soltar() };
    }

    async function tarjeta() {
      try {
        const [w, h] = FOTOGRAMA;
        const cam = await camara(w, h);
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const x = c.getContext('2d');
        const s = vertical ? 0.92 : 1.55;
        x.drawImage(cam.foto({ B: await F.escultura(), posB: [0, vertical ? 0.42 : 0.7, s, 0], fondoB: { color: '#12072f' }, fondoA: { color: '#12072f' }, golpe: 0.2 }), 0, 0);
        cam.soltar();
        x.fillStyle = '#fff';
        x.textAlign = 'left';
        x.fillText(tarjetaTexto(x, `${T.titulo} ${d.year}`, 62, 700, 936), 72, 142);
        const dato = (valor, nombre, px, y) => { x.fillStyle = '#fff'; x.fillText(tarjetaTexto(x, valor, 84, 700, 440), px, y); x.fillStyle = '#c9b8ff'; x.fillText(tarjetaTexto(x, nombre, 34, 500, 440, TEXTO), px, y + 50); };
        dato(num(mins), T.tarjetaMin, 72, 1190);
        dato(num(d.activeDays), T.tarjetaDias, 580, 1190);
        const lista = (titulo, filas, px) => {
          x.fillStyle = '#c9b8ff';
          x.fillText(tarjetaTexto(x, titulo, 34, 500, 430, TEXTO), px, 1370);
          x.fillStyle = '#fff';
          filas.forEach((f, i) => x.fillText(tarjetaTexto(x, `${i + 1}  ${f}`, 36, 700, 440, TEXTO), px, 1428 + i * 56));
        };
        lista(T.tarjetaCanciones, d.songs.slice(0, 5).map((q) => T_(q.track)), 72);
        lista(T.tarjetaArtistas, d.artists.slice(0, 5).map((a) => a.name), 580);
        x.fillStyle = '#fff';
        x.fillText(tarjetaTexto(x, api.t(d.arquetipo.name), 52, 700, 936), 72, 1772);
        x.fillStyle = '#c9b8ff';
        x.fillText(tarjetaTexto(x, 'lukoffmon.github.io/LiquidBrush', 32, 500, 936, TEXTO), 72, 1832);
        return await new Promise((ok) => c.toBlob(ok, 'image/png'));
      } catch (error) {
        console.warn('[Liquid] No se pudo dibujar la tarjeta:', error);
        return null;
      }
    }

    const formato = () => ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((f) => window.MediaRecorder?.isTypeSupported?.(f));
    const puedeGrabar = () => Boolean(HTMLCanvasElement.prototype.captureStream && formato());

    async function hacerVideo(b) {
      if (S.video) { api.compartir(S.video, `liquid-${d.year}.${S.video.type.includes('mp4') ? 'mp4' : 'webm'}`); return; }
      if (S.grabando) return;
      S.grabando = true;
      let cam = null;
      try {
        const [w, h] = [720, 1280];
        cam = await camara(w, h);
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const x = c.getContext('2d');
        const [fA, fU] = await Promise.all([art ? foto(art.songs[0]) : null, foto(d.songs[0].track)]);
        const y = vertical ? 0.1 : 0.17;
        const s = vertical ? 0.94 : 0.94;
        const nombre = art ? await F.artista() : null;
        const planos = [
          { f: await F.ano(), color: '#000000', arriba: T.titulo, abajo: '' },
          { f: await F.min(), color: '#1c0b4a', arriba: '', abajo: T.vMin },
          ...(genero && await F.genero() ? [{ f: await F.genero(), color: colorGenero, arriba: T.vGenero, abajo: '' }] : []),
          ...(art ? [{ f: nombre || await F.disco(), color: fA?.color || '#5a1746', foto: fA, lente: nombre ? 0 : 1, arriba: T.vArtista, abajo: nombre ? '' : art.name }] : []),
          { f: await F.disco(), color: fU?.color || '#173fb4', foto: fU, lente: 1, arriba: T.vCancion, abajo: T_(d.songs[0].track), gira: 0.5 },
          { f: await F.escultura(), color: '#1c0b4a', arriba: T.vForma(d.year), abajo: 'lukoffmon.github.io/LiquidBrush', gira: 0.25, dura: 3.4 }
        ];
        let suma = 0;
        planos.forEach((p) => { p.de = suma; suma += p.dura || 2.1; });
        const dibujar = (t) => {
          let k = planos.length - 1;
          while (k > 0 && planos[k].de > t) k--;
          const [p, q] = [planos[k], planos[k - 1]];
          const l = t - p.de;
          const mez = frena(limitar(l / 0.6));
          const pared = (o) => ({ color: o?.color || '#000000', foto: o?.foto || null, cantidad: o?.foto ? 0.85 : 0 });
          const g = new Float32Array(GOTAS * 3);
          for (let i = 0; i < 6; i++) { const a = t * (0.5 + 0.1 * i) + i * 1.9; g.set([Math.cos(a) * 0.46, y + Math.sin(a * 1.2) * 0.6, 0.02 + 0.004 * i], i * 3); }
          x.drawImage(cam.foto({
            A: q?.f, B: p.f, mezcla: q ? mez : suave(limitar(l / 1.1)), derretir: Math.sin(Math.PI * limitar(l / 0.6)) * 0.9, posA: [0, y, s, q ? (q.gira || 0) * (t - q.de) : 0], posB: [0, y, s, (p.gira || 0) * l],
            fondoA: pared(q || p), fondoB: pared(p), corte: limitar(l / 0.6), lente: p.lente || 0, golpe: Math.exp(-l * 4) * 0.9, gotas: g, t: t + 2, chorros: 0.8, tinte: p.foto?.tinte || [0.62, 0.5, 1]
          }), 0, 0);
          x.textAlign = 'center';
          x.fillStyle = claro(p.color) ? '#120a24' : '#ffffff';
          x.globalAlpha = limitar((l - 0.25) / 0.3);
          if (p.arriba) x.fillText(tarjetaTexto(x, p.arriba, 46, 700, 620), w / 2, 210);
          if (p.abajo) x.fillText(tarjetaTexto(x, p.abajo, p.abajo.includes('/') ? 30 : 46, p.abajo.includes('/') ? 500 : 700, 620, p.abajo.includes('/') ? TEXTO : FUENTE), w / 2, 1090);
          x.globalAlpha = 1;
        };
        dibujar(0);
        const partes = [];
        const grabadora = new MediaRecorder(c.captureStream(30), { mimeType: formato(), videoBitsPerSecond: 9e6 });
        grabadora.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
        const fin = new Promise((ok, mal) => { grabadora.onstop = ok; grabadora.onerror = mal; });
        grabadora.start(500);
        const t0 = performance.now();
        await new Promise((ok) => {
          const paso = () => {
            const t = (performance.now() - t0) / 1000;
            if (t >= suma || cerrado) { ok(); return; }
            dibujar(t);
            b.textContent = T.grabando(Math.ceil(suma - t));
            requestAnimationFrame(paso);
          };
          paso();
        });
        grabadora.stop();
        await fin;
        if (cerrado) return;
        S.video = new Blob(partes, { type: formato().split(';')[0] });
        b.textContent = T.compartirVideo;
        b.classList.add('listo');
        api.haptic([20, 40, 40]);
      } catch (error) {
        console.warn('[Liquid] No se pudo grabar el video:', error);
        b.textContent = T.videoMal;
        b.disabled = true;
      } finally {
        S.grabando = false;
        cam?.soltar();
      }
    }

    /* ---------- Ir de una escena a otra ---------- */
    function ir(i, atras = false) {
      const n = limitar(i, 0, E.length - 1);
      if (n === indice && !atras) return;
      indice = n;
      te = 0;
      const e = E[n];
      pasos = [...e.pasos];
      const nueva = crear('section', `ano-caja en-${e.id}`);
      caja = nueva;
      nueva.append(...e.montar());
      const vieja = escenario.lastElementChild;
      if (vieja) { vieja.classList.add('se-va'); vieja.inert = true; setTimeout(() => vieja.remove(), 260); }
      escenario.append(nueva);
      el.dataset.escena = e.id;
      modoGotas = 'orbita';
      el.classList.toggle('sin-toque', e.dura === 0);
      barra.setAttribute('aria-label', T.progreso(n + 1, E.length));
      [...barra.children].forEach((s, k) => s.style.setProperty('--v', k < n ? 1 : 0));
      if (pausado) pausar(false);
      if (n > 0 && conSonido && e.pista && !e.sin) api.sonar(e.pista);
      const foco = nueva.querySelector('.empezar') || (e.id === 'final' ? nueva.querySelector('button') : null);
      (foco || el).focus({ preventScroll: true });
    }

    function empezar() {
      fx.abrir();
      if (navigator.userActivation?.isActive !== false) pedirInclinacion();
      ir(1);
    }

    function pausar(si) {
      pausado = si;
      el.classList.toggle('en-pausa', si);
      cambiarIcono(bPausa, si ? 'play' : 'pause', si ? T.seguir : T.pausar);
    }

    function sonido() {
      conSonido = !conSonido;
      fx.mudo(!conSonido);
      cambiarIcono(bSonido, conSonido ? 'volume-high' : 'volume-mute', conSonido ? T.sonidoSi : T.sonidoNo);
      if (!conSonido) api.callar();
      else if (indice > 0) api.sonar(E[indice].pista || d.songs[0].track);
    }

    function cerrar() {
      if (cerrado) return;
      cerrado = true;
      cancelAnimationFrame(cuadro);
      document.removeEventListener('keydown', teclas);
      document.removeEventListener('visibilitychange', ocultar);
      removeEventListener('resize', medir);
      removeEventListener('deviceorientation', inclinar);
      taller.cerrar();
      fx.cerrar();
      if (S.urlTarjeta) URL.revokeObjectURL(S.urlTarjeta);
      el.close();
      el.remove();
      metal.soltar();
      document.body.classList.remove('resumen-open');
      api.alCerrar?.();
    }

    /* ---------- Cada cuadro ---------- */
    const datosGotas = new Float32Array(GOTAS * 3);
    function moverGotas(dt) {
      gotas.forEach((g) => {
        if (g.i === 0 && dedo.dentro > 0.02) {
          g.vx = (dedo.x - g.x) * 14;
          g.vy = (dedo.y - g.y) * 14;
          g.x += g.vx * dt;
          g.y += g.vy * dt;
          return;
        }
        if (modoGotas === 'lluvia') {
          g.vy -= 2.6 * dt;
          g.vx *= 0.98;
          g.x += g.vx * dt;
          g.y += g.vy * dt;
          if (g.y < CENTRO[1] - 0.1) { g.y = alto / 2 + 0.1 + Math.random() * 0.7; g.x = (Math.random() - 0.5) * ancho * 0.8; g.vy = -0.4; g.vx = 0; }
          return;
        }
        const a = S.t * (0.16 + 0.05 * (g.i % 4)) + g.i * 1.9;
        const lejos = modoGotas === 'fuera' ? 2.2 : 1;
        const mx = S.posB[0] + Math.cos(a) * ancho * 0.45 * lejos;
        const my = S.posB[1] + Math.sin(a * 1.27 + g.i) * (modoGotas === 'abajo' ? 0.2 : vertical ? 0.5 : 0.32) * lejos;
        const tira = modoGotas === 'fuera' ? 14 : 5;
        g.vx += ((mx - g.x) * tira - g.vx * 2.1) * dt;
        g.vy += ((my - g.y) * tira - g.vy * 2.1) * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
      });
      gotas.forEach((g) => datosGotas.set([g.x, g.y, g.r * (1 + 0.3 * S.golpe) * (g.i === 0 ? 1 + 1.6 * dedo.dentro : 1)], g.i * 3));
    }

    function paso(ms) {
      cuadro = requestAnimationFrame(paso);
      const salto = ms - (antes || ms);
      antes = ms;
      const dt = Math.min(0.05, salto / 1000);
      // Si el equipo no llega (menos de unos 30 por segundo de forma seguida), menos resolución
      if (salto > 0 && salto < 1500 && !S.grabando) {
        lentos = Math.max(0, lentos + (salto > 34 ? Math.min(6, salto / 34) : -0.7));
        if (lentos > 26 && finura > 0.36) { finura *= 0.76; lentos = 0; medir(); }
      }
      if (pausado) return;
      S.t += dt;
      te += dt;
      const e = E[indice];
      while (pasos.length && pasos[0][0] <= te) pasos.shift()[1]();
      const seg = barra.children[indice];
      if (seg) seg.style.setProperty('--v', e.dura ? limitar(te / e.dura) : 1);

      const sube = (v, meta, k) => v + (meta - v) * (1 - Math.exp(-k * dt));
      S.mezcla = limitar(S.mezcla + dt / S.mezclaS);
      S.corte = limitar(S.corte + dt / S.corteS);
      S.lente = sube(S.lente, S.metaLente, 6);
      S.chorros = sube(S.chorros, S.mezcla >= 1 ? S.metaChorros : 0, 2.5);
      S.tinte = S.tinte.map((v, i) => sube(v, S.metaTinte[i], 4));
      for (let i = 0; i < 3; i++) S.posB[i] = sube(S.posB[i], S.metaB[i], 5);
      S.impulso *= Math.exp(-3.4 * dt);
      const musica = conSonido && indice > 0 ? api.energia(ms) * (calma ? 0.35 : 1) : 0;
      S.golpe = Math.max(S.impulso, sube(S.golpe, musica * 0.7, 14));
      S.vGiro *= Math.exp(-1.3 * dt);
      S.giro += (S.vBase + S.vGiro) * dt;
      // El reloj entra dando vueltas y frena en su sitio
      if (e.id === 'hora' && te < 1.7) S.giro = (1 - frena(te / 1.7)) * 9;
      S.posB[3] = S.giro;
      dedo.dentro = sube(dedo.dentro, dedo.baja || ms - dedo.ultimo < 900 ? 1 : 0, 6);
      S.mira = S.mira.map((v, i) => sube(v, S.metaMira[i], 5));
      moverGotas(dt);
      metal.pintar({ ...S, mezcla: suave(S.mezcla), derretir: S.mezcla < 1 ? Math.sin(Math.PI * S.mezcla) * 0.95 : 0, gotas: datosGotas, unidad: ancho });
      if (e.dura && te >= e.dura) ir(indice + 1);
    }

    /* ---------- Manos: tocar, mantener, arrastrar e inclinar ---------- */
    let mantener = 0;
    let retenido = false;
    let arrastre = 0;
    const GIRABLES = ['uno', 'forma'];
    const angulo = () => Math.atan2(dedo.y - S.posB[1], dedo.x - S.posB[0]);
    el.addEventListener('pointerdown', (e) => {
      if (indice > 0) fx.abrir();
      if (e.target.closest('button')) return;
      [dedo.x, dedo.y] = mundo(e);
      dedo.baja = true;
      arrastre = 0;
      dedo.angulo = GIRABLES.includes(E[indice].id) && Math.hypot(dedo.x - S.posB[0], dedo.y - S.posB[1]) < 0.5 * S.posB[2] ? angulo() : null;
      if (dedo.angulo === null && E[indice].dura) mantener = setTimeout(() => { retenido = true; pausar(true); }, 280);
    });
    el.addEventListener('pointermove', (e) => {
      const [x, y] = mundo(e);
      arrastre += Math.hypot(x - dedo.x, y - dedo.y);
      dedo.x = x;
      dedo.y = y;
      dedo.ultimo = performance.now();
      if (e.pointerType === 'mouse') S.metaMira = [(-x / ancho) * 0.5, (-y / alto) * 0.4];
      if (dedo.baja && dedo.angulo !== null) {
        const a = angulo();
        const giro = Math.atan2(Math.sin(a - dedo.angulo), Math.cos(a - dedo.angulo));
        dedo.angulo = a;
        S.giro += giro;
        S.vGiro = limitar(S.vGiro * 0.6 + giro * 26, -14, 14);
        S.impulso = Math.max(S.impulso, Math.min(0.5, Math.abs(giro) * 3));
      }
    });
    const soltar = (e) => {
      if (!dedo.baja) return;
      dedo.baja = false;
      clearTimeout(mantener);
      if (retenido) { retenido = false; pausar(false); return; }
      if (e.type !== 'pointerup' || e.target.closest('button') || arrastre > 0.05 || !E[indice].dura) return;
      ir(indice + (dedo.x < -ancho * 0.2 ? -1 : 1));
    };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => el.addEventListener(n, soltar));
    const inclinar = (e) => { if (e.gamma !== null) S.metaMira = [limitar(e.gamma / 60, -0.6, 0.6), limitar((e.beta - 45) / 90, -0.5, 0.5)]; };
    // En iPhone hace falta permiso y sacaría un aviso en mitad de la película: ahí no se pide
    function pedirInclinacion() { if (!calma && window.DeviceOrientationEvent && !window.DeviceOrientationEvent.requestPermission && matchMedia('(pointer: coarse)').matches) addEventListener('deviceorientation', inclinar); }
    function teclas(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); if (indice === 0) empezar(); else ir(indice + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(indice - 1); } else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); pausar(!pausado); }
    }
    function ocultar() { if (document.hidden && !pausado && !S.grabando) pausar(true); }

    /* ---------- Montaje ---------- */
    E.forEach(() => barra.append(crear('i')));
    const bPausa = boton('ano-b', T.pausar, 'pause', () => pausar(!pausado));
    const bSonido = boton('ano-b', T.sonidoSi, 'volume-high', sonido);
    util.append(bPausa, bSonido, boton('ano-b', T.cerrar, 'close', cerrar));
    const bAntes = boton('ano-lado antes', T.antes, null, () => ir(indice - 1));
    const bDespues = boton('ano-lado despues', T.despues, null, () => ir(indice + 1));
    el.append(lienzo, escenario, barra, util, bAntes, bDespues);
    el.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(); });
    lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!cerrado) { cerrar(); api.alFallar?.(Math.max(0, indice)); } });
    document.addEventListener('keydown', teclas);
    document.addEventListener('visibilitychange', ocultar);
    addEventListener('resize', medir);
    document.body.append(el);
    el.showModal();
    document.body.classList.add('resumen-open');
    medir();
    const cargando = crear('p', 'ano-cargando', T.preparando);
    escenario.append(cargando);
    // La letra redonda es parte del metal: se espera un momento por ella (sin conexión, sigue con otra)
    const letra = Promise.race([Promise.all([document.fonts.load(`800 40px Unbounded`, 'Año 2026'), document.fonts.load('500 20px Onest', 'Año')]), new Promise((ok) => setTimeout(ok, 3500))]).catch(() => {});
    letra.then(() => {
      if (cerrado) return;
      cargando.remove();
      ir(api.desde || 0);
      cuadro = requestAnimationFrame(paso);
      // El resto de las formas y portadas, en el orden en que van a salir
      [() => F.min(0.07), () => F.min(0.21), () => F.min(0.46), () => F.min(0.74), () => F.min(0.92), F.min, F.gota, F.disco, F.dias, F.racha, F.reloj, F.record, ...(genero ? [F.genero] : []), ...(art ? [F.artista, F.barras] : []), ...cuenta.map((s) => () => F.numero(s.n)), () => F.numero(2), F.perso, F.escultura]
        .forEach((f, i) => setTimeout(() => { if (cerrado) return; taller.adelantar = true; f(); taller.adelantar = false; }, 40 * i));
      [d.firstTrack, art?.songs[0], ...d.songs.slice(0, 5).map((s) => s.track)].filter(Boolean).forEach((tr, i) => setTimeout(() => { if (!cerrado) foto(tr); }, 500 + 120 * i));
    });
    const mando = { cerrar, ir, pausar, escenas: E.map((e) => e.id), get escena() { return E[indice]?.id; }, get te() { return te; }, get finura() { return finura; } };
    window.__cine = mando; // para las pruebas
    return mando;
  }

  window.AnoLiquido = { abrir };
})();
