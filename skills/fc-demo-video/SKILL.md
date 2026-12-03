---
name: fc-demo-video
description: Guía y plantillas del equipo de Aplicaciones y Software de Farmcorp para producir videos de demo (1 minuto, 1920x1080, 60 fps) de una aplicación web con datos de demostración — grabación determinista cuadro a cuadro con puppeteer + ffmpeg, cámara de zoom que sigue al cursor, textos de venta junto a la demo, números que suben contando, fragmentos de pantalla y cierre con animación. Usar siempre que se pida grabar, armar o rehacer un video de demo, promo o tutorial de una plataforma (FC One, Supply+, Fidelización, Dashboard, centro de ayuda), o cambiar los textos, tiempos o escenas de uno ya hecho.
---

# Videos de demo de plataformas (FC One y módulos)

Resultado esperado: un `.mp4` de **máximo 1 minuto**, 1920×1080, 60 fps, con la app **real y en vivo** (nunca capturas pegadas), datos de demostración, y textos de venta que se alcanzan a leer.

Al aplicar esta guía: **no modifiques el repo de la aplicación** (ni sus APIs). Todo lo que se necesita se hace con interceptación de peticiones y scripts en una carpeta aparte. Si hay que tocar el repo (instalar una dependencia declarada, aplicar un stash), avísalo y déjalo como estaba.

## Reglas del usuario (aprendidas con feedback real)

- **Datos de demostración**: sin credenciales; nombres y números salen de los mocks. **No poner etiquetas tipo «datos simulados»** en pantalla (el usuario las quitó: para él los datos son los de la plataforma). Aun así, avisarle en el reporte de que los números son inventados. Nunca mostrar ni hacer clic en la cuenta Microsoft del usuario.
- **El login se muestra pero no se opera**: la laptop enciende con la pantalla de login y hace fundido al home (sesión ya abierta). Saludo del home: «Buenos días, Farmcorp» (no «Buenas tardes, <nombre>»).
- **Perfil no administrador** para el Dashboard y para los módulos (se ve lo que vería un usuario normal).
- **Texto**: color fijo (un solo acento, rosa `#e6277e`), **sin pastillas/chips**, **sin degradados de arcoíris**, sin guiones decorativos. Frases cortas de dos líneas (la primera en gris, la segunda en oscuro), **sin párrafos**, **≥ 3 s en pantalla cada una**. Si hay mucho texto «se opaca» y no se lee.
- **Mostrar números** (suben contando) y **fragmentos individuales** de la pantalla real (tarjetas KPI, gráfica de avance) gusta mucho.
- **Mezclar formatos** entre escenas para que no se sienta simple: ventana a la derecha, a la izquierda, titular arriba, pantalla completa con la escena «levantada» (oscurecida) y fragmentos.
- **El texto se coloca y la demo sigue** (sin congelar la pantalla). Referencia del estilo: texto a un lado + ventana flotante con sombra sobre un fondo suave de un solo tono.
- **Máximo 1 minuto**. Presupuesto orientativo (video final de FC One ≈ 57 s): intro 7,5 s · 4 escenas de 7–19 s · cierre 3,7 s · remate con dispositivos 6,4 s · fundidos de 0,4 s.
- **Cierre**: usar el video de cierre del usuario (animación del logo), sin texto encima. Si el logo cambia, se reconstruye con `cierre.html` + `render_cierre.js` (parte del SVG del logo: puntos que orbitan → anillo → O → barra → n, e, FC; 3,7 s) en vez de editar el video. Después, un **remate con dispositivos** (`devices.html` + `render_devices.js`, ≈ 6 s): el logo (el mismo SVG) arranca exactamente donde termina el cierre, sube y se achica, aparece «Desde cualquier dispositivo, / FC One está contigo.» y entran laptop, tablet y celular con la app **viva** en iframes (viewports 1440×900, 1024×768 y 390×844 escalados a cada pantalla). Sin fundido a negro.
- **Centro de ayuda**: preguntar «¿Necesitas saber qué hacer? ¿Tienes preguntas sobre los sistemas?», abrir la tarjeta del sistema (p. ej. Odoo Seres), bajar hasta la galería de capturas, abrir una y pasar a la siguiente con `ArrowRight` (ver `reference/help_scene_example.txt`). Las imágenes vienen del almacenamiento real y cargan bien a través de la interceptación (`req.continue()`).
- **Intro**: laptop en un cuarto oscuro sobre un escritorio, pantalla brillando, **sin personajes** (no se establecían bien); luego zoom al sistema real renderizado en vivo.

## Herramientas

`node` ≥ 20, `puppeteer-core`, Microsoft Edge (`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`, headless), `ffmpeg-static`. Instalar en la carpeta de trabajo: `npm i puppeteer-core ffmpeg-static`. En Windows con git-bash: **escribe los scripts con la herramienta de archivos**, no con heredocs largos (las comillas y barras se rompen).

## Flujo

1. **Levantar la app** (Vite) con las variables de las APIs apuntando a puertos locales falsos. Si una página falla por un paquete que falta, instalar con `pnpm install --frozen-lockfile` (no cambia el repo). Comprobar con captura que la pantalla es la real y no «módulo en construcción».
2. **Mocks** (`reference/mocks.example.js`): `page.setRequestInterception(true)`; responder identidad (`/identity/profile`, `/permissions`, `/modules`), cada API del módulo y, si hay Microsoft Graph/MSAL, servir un módulo stub en lugar del archivo de auth. Los datos se inventan en el propio mock. Las descargas se bloquean por CDP.
3. **Reconocimiento**: script corto que carga cada pantalla, toma captura y lista botones/enlaces con sus coordenadas. Verifica ahí menús, filtros, y qué cambia de lugar tras interactuar.
4. **Grabación por escena** (`reference/record_engine.js`): una escena por ejecución, `TEMPO=<k> CLIPCAM=1 node record_engine.js <modo>`. Genera `seg_<modo>.mp4` y `seg_<modo>.marks.json` (instantes clave con `mark('nombre')`). Se pueden grabar varias escenas en paralelo.
5. **Capa de texto** (`reference/text.html` + `render_text.js`): PNG con transparencia cuadro a cuadro → `.mov`. Una escena = `{layout, win, label, beats[]}`; cada beat `{t0,t1,tag,tagText,l1,l2,stat?,lift?}`.
6. **Montaje** (`reference/build_final.js`): fondo + demo escalada con máscara redondeada + capa de texto, `xfade` entre escenas, intro y cierre. Los tiempos de los beats salen de los `marks`.
7. **Revisión**: hoja de contactos (`fps=1/3.5,scale=640:-1,tile=4x4`) y mirar escenas clave a tamaño real. Entregar con una tabla **texto + segundos** para que el usuario cambie frases sin rehacer todo.

## Cómo funciona la grabación determinista

- No se graba pantalla: por cada cuadro (1/60 s) se avanza el tiempo, se pausa y se «pasea» `document.getAnimations()` con `window.__step(t)`, se mueve el ratón y se captura JPEG → ffmpeg (`libx264 -crf 14`). Nada depende de la velocidad del equipo.
- **Cámara de demo** (`CLIPCAM=1`): zoom en espacio logarítmico con easing, centro limitado a la página, que sigue al cursor. Se captura con `page.screenshot({clip:{x,y,width,height,scale}, captureBeyondViewport:false})` y se reescala a 1920×1080. **No usar `transform` en `body`**: deforma los menús flotantes (se salen del botón). Con scroll, `clip.y` = `scrollY` + coordenada de cámara.
- El cursor es un `div` propio (`#fcCursor`) con escala `1/zoom` para que mida igual a cualquier zoom.
- `TEMPO` divide todas las esperas, movimientos y zooms; no acelera las animaciones de la app (a >2,0 pueden cortarse menús que aún no abren).
- Para mostrar «Validando…/Descargando…» el tiempo justo, las respuestas de red se retienen con `gate.hold` y se liberan con `gate.release()`.

## Trampas conocidas

- **iframes y almacenamiento**: Chrome particiona el `localStorage` del iframe; la sesión simulada se siembra **desde dentro del iframe** (`frame.evaluate`) y luego se navega a `/home`.
- **Saludo por hora**: la app usa `new Date().getHours()`; sobrescribir `Date.prototype.getHours` a 9 con `evaluateOnNewDocument`.
- **Animaciones con `setTimeout(…,700)`** (anillo de apertura del módulo): parchear para dispararlas con `window.__fire()` y mantener el control del tiempo.
- **Botones que se mueven**: tras ordenar una tabla aparece «Limpiar todo» y «Ampliar» se desplaza. Calcular las coordenadas **por texto del botón** en el momento del clic, no con números fijos.
- **Ampliar/pantalla completa** es un `fixed inset-0` dentro de la página (no usa Fullscreen API).
- **Mapa de calor «todo verde»**: la escala usa la media y el máximo de todas las filas; los datos mock deben tener un grupo de valores altos para que, al ordenar de mayor a menor, la página visible salga verde.
- **Listas desplegables largas** (selector de columnas): hacer `scrollIntoView` de la opción antes de hacer clic.
- **Scroll de página**: el máximo es `scrollHeight - innerHeight`; no apuntar más allá.
- **Frames del mismo nombre**: en las vistas previas usar tiempos no enteros (`ov_20.5.png`).
- **El módulo depende de la rama**: tras `git pull` + stash, una pantalla puede volver a «Módulo en construcción». Si el usuario trabaja en una rama o stash, aplica el stash **sin pop** solo para grabar y restaura con `git reset --hard HEAD && git clean -fd` **solo si** el árbol estaba limpio antes de aplicarlo.
- **Navegar entre páginas de una SPA conserva el scroll**: tras el clic, esperar la nueva ruta y hacer `scrollTo(0,0)` antes del siguiente cuadro; si no, se ve un salto («corte raro»).
- **Galerías/modales**: dejar la primera captura ≥ 1 s y la importante ≥ 3 s, con la cámara acercada (≈ 1,3×) para que se lea; no poner texto encima ni cortar al cierre enseguida.
- **Servidor de desarrollo**: apagarlo al terminar (filtrar por línea de comandos `vite.js --port <puerto>`).
- **Descarga/diálogo del sistema**: denegar descargas y poner `showDirectoryPicker = undefined`, si no el navegador se cierra a mitad de grabación.
- **Un `FALLO` silencioso**: ejecutar el grabador con `> log 2>&1` y buscar `FALLO|OK seg`; si el `.mp4` es viejo, la ejecución falló.

## Formatos de escena (`layout`)

| layout | Dónde va la demo | Para qué |
|---|---|---|
| `right` | Ventana a la derecha, texto a la izquierda | Escenas largas con varios pasos |
| `left` | Ventana a la izquierda, texto a la derecha | Alternar con `right` |
| `top` | Titular centrado arriba, ventana grande abajo | Escenas cortas, mucho contenido visual |
| `full` | Demo a pantalla completa; el beat con `lift` oscurece la escena y muestra fragmentos (`frag/*.png`) con número | Dashboards, preguntas, momentos de impacto |

Un beat con `stat:{to,suffix,label}` muestra un número grande que sube contando. Los fragmentos (`lift:[{src,w}]`) se recortan de la propia app (captura 2× de un elemento) y se guardan en `frag/`.

## Estructura de texto recomendada

`NN  ETIQUETA` (número en rosa) → línea 1 gris → línea 2 oscura (≤ 6 palabras cada una). Una idea por beat, ≥ 3 s, números cuando existan. Ejemplos aceptados: «Tus tareas, siempre al día.» · «Avance real frente a lo esperado.» · «Valida y descarga en un solo clic.» · «Últimos 30 días, todo en verde.» · «¿Necesitas saber qué hacer? ¿Tienes preguntas sobre los sistemas?»

## Lista de comprobación antes de entregar

- [ ] Dura ≤ 60 s, 1920×1080, 60 fps (`ffmpeg -i video.mp4`).
- [ ] Ninguna pantalla muestra errores, «en construcción», credenciales ni etiquetas de «simulado»; el login no recibe clic; saludo «Buenos días, Farmcorp».
- [ ] Texto: sin pastillas, un solo acento, cada frase ≥ 3 s, sin solapes entre beats.
- [ ] Formatos mezclados (al menos 3 layouts distintos).
- [ ] Cierre del usuario sin texto encima, seguido del remate con dispositivos.
- [ ] Tabla de textos y tiempos entregada (`node transcript.js`).
- [ ] Servidor de desarrollo apagado y repo de la app sin cambios (`git status`).
- [ ] Fuentes copiadas a `video-intro/fuente/` y versión anterior movida a `anteriores/`.

## Plantillas incluidas (`reference/`)

`record_engine.js`, `mocks.example.js`, `render_text.js`, `text.html`, `bg.html`, `build_final.js` (la ruta del cierre va en la variable de entorno `CIERRE`), `cierre.html` + `render_cierre.js` (animación del logo), `transcript.js`, `devices.html` + `render_devices.js` (remate con dispositivos), `help_scene_example.txt` (flujo del centro de ayuda). Son el código real usado para FC One, con las rutas y escenas de ese caso: **copiarlas y adaptar** `RING` (coordenadas de los módulos), los bloques `if (which === '…')` de cada escena, los mocks y la lista `scenes()`.

## Notas de la última ronda

- **Centro de ayuda sin cortes**: al abrir una guía, la página se desvanece (`#root` con opacidad, cuadro a cuadro) y vuelve a aparecer ya cargada (esperar `img.complete` con `loading='eager'` mientras está oculta). La cámara no se «resetea» con salto: un solo movimiento de zoom que ocurre mientras baja el scroll. En la capa de texto, dos beats seguidos con `lift` comparten un solo velo (`scrimHold` en el primero y `noScrim` en el segundo) para que no parpadee.
- **Celular con un sitio externo**: `phone.html` + `render_phone.js` generan un `.mov` con transparencia (sitio real en un iframe) que se superpone a la escena (`phone` en la escena de `build_final.js`).
- **Escena «Próximamente»** (`soon.html` + `render_soon.js`): logo arriba (misma posición que el remate), título y dos columnas grandes; se une con fundido tras los dispositivos.
- **Recorte de arranque por escena** (`SS` en `build_final.js`): el home se repite al entrar a cada módulo; se puede recortar sin desfasar los textos.
- **Presupuesto**: ≤ 59 s; al agregar contenido, recortar `TRIMX`/`SS` antes de acelerar.
