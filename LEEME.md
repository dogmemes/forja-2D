# Forja 2D v2

> Todo lo que trae Forja 2D es propio: el código, los iconos, los dibujos de fábrica (carpeta `arte/`)
> y los 98 sonidos (sintetizados con `tools/gen_sonidos.py`).

Editor de juegos 2D para PC y Android: pantalla "Mis juegos",
panel de abajo con Tile / Deco / Actor / Prop / Item / Weapon, tarjeta "Añadir",
engranaje ⚙ en cada recurso con su ficha (Atributos básicos, Equipo, Impedir paso,
Hitbox, Física, Lógica con bloques) y editor de pixel art con animación.

## Tus propios dibujos para el motor (carpeta `arte/`)
En `arte/` están, como PNG, todos los dibujos que trae Forja al crear un juego (3 tiles, nube, arbusto, 4 personajes, moneda, corazón, bandera y bola de fuego).
- Redibújalos con tu programa favorito (Aseprite, Photoshop, Krita, Piskel…) **sin cambiarles el nombre**. Pueden ser más grandes que 16x16 (32x32, 64x64…).
- Para animar uno: `heroe_1.png`, `heroe_2.png`, `heroe_3.png`… (un archivo por cuadro).
- Para agregar recursos nuevos: pon el PNG y descríbelo en `arte/nuevos.json`, por ejemplo
  `{ "espada.png": { "nombre": "Espada", "tipo": "item", "ancho": 32, "alto": 32, "solido": false } }` (tipos: tile, deco, actor, prop, item, weapon).
- Después corre `python tools/empaquetar_arte.py`: mete tus dibujos en `app/forja_arte.js` y desde ahí salen en cada juego nuevo.
  Los que no cambiaste se saltan. Luego vuelve a armar el `.exe` / APK.

## Usarlo ya en PC
Descarga `Forja2D_Windows.zip`, descomprime y abre `Forja 2D.exe`.

## Capas con objetos, vista en blanco y negro y partículas (2D)
- **Capas de verdad**: los actores y decos ahora **pertenecen a la capa donde los pones** (la que esté activa en el botón de capas).
  - **Ocultar** la capa (ojo) oculta también sus objetos; **Eliminar** la capa borra sus tiles y sus objetos (te dice cuántos).
  - Solo puedes **seleccionar, mover y borrar** los objetos de la capa activa; los de otras capas no se tocan por accidente.
  - Barra del objeto seleccionado → botón de capas: **Mover a otra capa**. Cada capa muestra cuántos objetos tiene.
  - Menú ⋯ de la capa: poner delante/detrás de la principal, **Subir / Bajar** (orden de dibujo) y eliminar.
  - Al jugar (y en el `.exe` / APK) cada capa dibuja sus tiles, sus objetos y sus partículas en su orden.
- **Ayuda visual**: mientras editas una capa, las demás se ven en **blanco y negro**: las de abajo semitransparentes (75 %) y las de arriba
  más transparentes (35 %). La capa activa se ve normal. Solo es del editor; el juego se ve a todo color.
- **Partículas**: componente **Partículas** con **vista previa en vivo** (toca la vista previa para soltar una ráfaga) y 13 **plantillas**:
  Fuego, Humo, Chispas, Explosión, Polvo, Magia, Lluvia, Nieve, Sangre, Confeti, Burbujas, Hojas y Estrellas. Elige una y ajusta (engranaje = más opciones):
  zona de salida (punto / cuerpo / círculo / línea), variación de velocidad, vida y tamaño, viento, frenado, giro, colores al azar,
  formas (círculo, cuadrado, estrella, suave, chispa, anillo, imagen de un recurso), seguir al objeto y ráfaga al empezar.
  - Comandos nuevos: **Soltar partículas (efecto)** en un objeto y **Crear partículas en un lugar** (System), con el efecto elegido de una lista.
  - En el `.exe` funcionan todas las formas excepto «Imagen» (sale círculo), «Seguir al objeto» y los dos comandos nuevos (el exportador te avisa).

## Android: APK listo (sin compilar) y exportar juegos a APK
Instala **`Forja2D.apk`** en tu celular (Android 7 o más nuevo; permite «instalar apps de origen desconocido» la primera vez).
Es el mismo editor, en pantalla táctil, y **crea APK de tus juegos dentro del propio celular**:
1. Abre tu juego → en la lista de juegos toca ⋯ → **Exportar como APK (Android)** (o en Ajustes → Exportar → *Android .apk*).
2. Elige el icono y toca **Exportar**. Tarda unos segundos.
3. Sale «APK listo»: **Instalar** lo instala en tu teléfono, **Guardar** lo guarda donde quieras para pasárselo a otros.
- Cada juego tiene su propio nombre de app, icono y paquete; respeta la orientación (horizontal / vertical) del juego.
- Los APK se firman con una llave que Android guarda en tu teléfono. Si reexportas el mismo juego se **actualiza**; si desinstalas Forja 2D
  se pierde la llave y habría que desinstalar antes el juego viejo.
- «Guardar proyecto» y todas las exportaciones usan «Guardar como…» de Android. El botón Atrás sale del mapa / de la prueba.
- Código en `android/` (Java sin librerías, sin Gradle). Para recompilar: `sh android/build.sh`
  (necesita `aapt zipalign apksigner dalvik-exchange libandroid-23-java openjdk-17-jdk-headless`). Genera `Forja2D.apk`.
  El editor lleva dentro `player.apk`, la plantilla que se convierte en cada juego exportado.

## Compilar PC + Android automáticamente (sin instalar nada)
1. Crea un repositorio en GitHub y sube TODO el contenido de esta carpeta.
2. Ve a la pestaña **Actions**. El flujo "Compilar Forja 2D" se ejecuta solo
   (o pulsa *Run workflow*).
3. Cuando termine (unos 5-10 min), abre la ejecución y descarga:
   - **Forja2D-Windows** → instalador `.exe` y versión portable
   - **Forja2D-Android** → `app-debug.apk` (instálalo en tu celular; permite
     "instalar apps de origen desconocido").

## Compilar a mano
Requisitos: Node.js 20. Para Android además Android Studio (JDK 17).

    npm install
    npm start              # abre el editor en PC
    npm run build:win      # crea el .exe en dist/
    npm run android        # crea el proyecto Android
    npm run android:open   # lo abre en Android Studio → Build > Build APK

## Pantallas

- **Mis juegos**: fondo claro, "Crear nuevo juego" arriba y cada juego con **Editar** y
  **Eliminar juego** (el botón ⋯ tiene Renombrar, Duplicar y las exportaciones).
- **Tablero de mapas**: lienzo azul que se arrastra (rueda o dos dedos = zoom). Cada mapa es
  una celda que puedes **mover arrastrándola**; tócala para abrirla. Su ⚙ abre el menú de
  colores: Fijar como mapa inicial, Copiar mapa, Renombrar, Eliminar mapa.
  Abajo: **Eliminar juego** y **Nuevo mapa** (Plataformas, RPG o Interfaz). A la derecha:
  **Ajustes** y **Probar**.
- **Editor de mapa**: volver + nombre arriba a la izquierda, columna verde a la derecha
  (**Ajustes**, **Datos** = variables, **Guardar**, **Probar**) y la caja de elementos abajo
  con el botón de **capa** (izquierda), **mano** y **borrador** (derecha).
  **Capas de tiles**: crea capas extra delante o detrás de los objetos, con o sin colisión,
  y ocúltalas mientras editas.
- **Ficha del objeto**: panel de abajo que deja ver el mapa. Arrastra la barra gris para
  hacerla más alta o bájala del todo para cerrarla. El ⚙ azul tiene Usar como pincel,
  Duplicar y Borrar.
- **Interfaces (UI)**: Botón, Botón A / B, Joystick, Texto, Panel, Barra de progreso,
  Deslizador, Interruptor, Caja de texto e Imagen. Ábrelas con Comando → Sistema →
  "Abrir interfaz" o márcalas "Mostrar al empezar".

## Objetos y scripts
- **Atributos básicos** + **componentes** (Física, Movimiento, Vida, Daño, Arma de fuego, Bala,
  Recogible, Resorte, Teletransportador, Desvanecimiento, Cinta transportadora, Escalera,
  Puerta de monstruos, Texto, Tile, Bloqueador de paso). **+ Componente** y **+ Disparador**.
- **Editor de scripts**: lienzo azul (arrástralo para moverte, Ctrl+rueda o
  dos dedos = zoom) y la paleta de bloques siempre abajo con **Control de flujo** y
  **Valores y operaciones**.
  - Toca un bloque de la paleta y se pone donde está la flechita (cursor).
  - O **arrástralo** al sitio exacto (en el celular: mantén el dedo un instante y arrastra).
  - Arrastra los bloques del script para moverlos, también dentro de un "Si" o un ciclo.
    Suéltalos en la **papelera** para borrarlos.
  - Toca un bloque: menú amarillo **Copiar / Copiar y pegar / Borrar** (y Pegar).
  - Toca un hueco blanco: sale el panel con los valores que caben ahí. También puedes
    arrastrar un valor desde "Valores y operaciones" hasta el hueco.
  - Arriba: deshacer / rehacer. A la derecha: Ajustes (zoom), Datos, Guardar y Probar.
- **El engranaje ⚙ de cada sección** (Atributos básicos y cada componente) abre el panel de
  propiedades: marca las opciones extra que quieres ver (Descripción, Ángulo, Color,
  Modo de mezcla, Opacidad, Activo, "Cuando se crea / es destruido / recibe la transmisión",
  Aceleración, Escalar paredes, golpes críticos, cargador, rebotes…). En los componentes
  también tiene Subir, Restablecer y Borrar.
- Componentes nuevos: Detector de colisión, Bloqueo por lados, Pelea cuerpo a cuerpo (espada),
  Bomba, Pico, Interruptor, Interacción (tecla E o botón B), Tablón de anuncios, Contorno y
  Control de diapositivas. Comandos nuevos: Atacar, Detonar, Encender/Apagar, Recargar,
  Generar monstruo, Activar/desactivar.
- **Animaciones 2D** (ficha → Atributos básicos → Animaciones 🎞, o componente "Animación"):
  cada objeto puede tener varias animaciones por cuadros: quieto, caminar, saltar, caer,
  atacar, herido, morir, escalar… Se dibujan en el editor de píxeles (botones de animación
  arriba de los cuadros), se cargan desde varias PNG a la vez o se toman de una hoja de
  sprites. Con el componente "Animación" el personaje cambia solo según lo que hace; también
  con el comando "Reproducir animación". La de "morir" se ve antes de desaparecer.
- **Física realista** (componente "Física realista"): cajas y círculos que giran, ruedan,
  rebotan, se apilan y se pueden empujar. Se enciende/apaga en Ajustes del mapa o con
  Comando → Sistema → "Física realista". Comandos: Empujar, Girar.
- **Huesos** (componente "Esqueleto"): editor de huesos con piezas (formas o imágenes),
  animaciones con claves y línea de tiempo, huesos que "cuelgan y se balancean" (pelo,
  colas) y **ragdoll al morir** (el cuerpo cae con física, articulación por articulación).
- **Teclado en los scripts**: bloques "Al presionar / Mientras se mantiene / Al soltar la
  tecla [X]" (con su contenido dentro, como los ciclos), disparadores con las mismas opciones
  y el valor "tecla [X] presionada". Puedes elegir cualquier tecla o pulsarla para capturarla.
- **Sin límite de píxeles**: el editor de dibujo acepta cualquier resolución (8, 16, 32, 64,
  128, 256, 512… o la que escribas) y al cambiarla se reescala el dibujo. Las imágenes que
  importas se guardan con su resolución original. "Suavizado de imagen" en la ficha.
- **Bloques**: Establecer, Crear variable, Ejecutar, Cambio gradual, Si / si
  no, si / si no, Por siempre, Repetir, Para (i de… a…), Mientras, Repetir hasta que, Separar,
  Saltar a la siguiente vuelta, Para cada objeto, Esperar, Esperar hasta, Aleatorio, Salida
  (con valor), Funciones (disparador "Función" + bloque "Llamar función"), Mostrar en consola y
  Comentario (agrupar bloques). Valores nuevos: mínimo/máximo, potencia, limitar, al azar entre
  varios, probabilidad %, "si… entonces… si no…", ángulo hacia, el más cercano del equipo,
  cantidad de objetos, trigonometría y logaritmos.
- **Cambios graduales**: con 33 curvas (lineal, suave, seno, cuadrática, cúbica,
  cuártica, quíntica, exponencial, circular, retroceso, elástica, rebote… de entrada, salida o
  ambas), modo "a" o "sumando", y también para colores y escala. Bloques de **Efectos**: rebotar,
  aplastar, latido, temblar, parpadear, dar vueltas, saltito, balancearse, deslizarse a, cambiar
  opacidad / escala / color, girar hasta y temblor de cámara.
- **Cámara**: zoom (con transición y curva), seguir a un objeto, mirar a una posición, volver al
  jugador y suavidad. Zoom inicial en los ajustes del mapa.
- **Establecer con objetos**: si pones un objeto (Jugador, Colisionador…) en un hueco de número,
  se convierte solo en "Jugador · Posición X" (o el atributo que estés cambiando). Hay una
  sección "Atributo de un objeto" con posición, vida, distancia, etc. de cualquier objeto.
- Más componentes: Partículas, Sendero (estela), Duplicar (repetir imagen),
  Nivel (experiencia), Item; y comandos de herencia (generar hijo, fijar como hijo, soltar,
  destruir hijos, contar y buscar hijos), Auto nav, Empezar/Dejar de atacar, Ángulo de tiro,
  Apuntar, Generar grupo de monstruos, Cinta Empezar/Detener, Tablón Mostrar/Ocultar…
- **UI desde el editor de mapa**: botón **UI** en la columna derecha → lista de
  interfaces del juego, "+ Nueva interfaz", Editar / Copiar / Borrar, y casillas "Se ve en este
  mapa" / "En todos los mapas". Se edita encima del mapa y al volver regresas a ese mapa.
- **Icono del juego**: al exportar se pide una imagen para el icono (se guarda con el juego).
- Incluye 98 sonidos propios (monedas, saltos, láser, daño, explosiones, mejoras, piano y más).

## Hitbox real, colisiones por script, scripts con nombre y equipos propios (2D)
- **Forma personalizada de verdad**: el polígono (hasta 16 puntos) y el círculo ya no se convierten en una caja al moverse.
  El objeto choca con suelo, bloques y otros objetos sólidos usando su **forma exacta** (SAT paso a paso), igual en el editor/HTML y en el `.exe`.
  Un triángulo con la punta hacia abajo, por ejemplo, pasa por encima de un escalón bajo que una caja no pasaría.
  (Las pendientes no se "suben" solas: el objeto se detiene donde su forma toca.)
  - **Formas cóncavas** (una «C», una «L», una herradura…) también valen: el motor las parte en triángulos, así que un objeto puede entrar en el hueco
    sin chocar con la caja. Además, **cualquier objeto** (aunque tenga hitbox normal) choca con la forma real de un sólido personalizado.
    Ojo: la hitbox personalizada solo se usa en **actores** (los decos no tienen cuerpo).
- **Activar / desactivar atributos con scripts**:
  - Atributos básicos (⚙ → marcar): **Colisión física** (choca con suelo y bloques) y **Detectar contactos** (tocar / ser tocado: disparadores,
    daño, recogibles, detectores…). Ambos se pueden cambiar mientras se juega con los comandos **Activar / desactivar colisión física** y
    **Activar / desactivar detección de contactos**, o con el bloque Establecer → *Colisión física* / *Detectar contactos*.
  - **Activar / desactivar un componente** (Vida, Daño, Movimiento, Arma de fuego…): elige el componente de la lista.
  - **Activar / desactivar un script**: elige el script por nombre (o "todos los scripts").
- **Scripts con nombre**: cada disparador es un script. Puedes tener **todos los que quieras en el mismo objeto** (incluso varios del mismo tipo).
  Se llaman "Script 1", "Script 2"… y puedes **cambiar el nombre** (⋯ → Cambiar nombre). El botón **ON / OFF** de cada script decide si empieza
  activo; un script desactivado no se ejecuta (tampoco sus teclas, temporizadores ni funciones) hasta que otro lo active con el comando.
- **Equipos propios**: en la ficha, toca el botón de Equipo → **+ Crear / editar equipos…** (nombre y color). Salen en todos los selectores
  de equipo (ficha, Detector de colisión, "En contacto con", "del equipo", "El más cercano del equipo", "es del equipo"…).
  Objetos de equipos distintos son rivales entre sí; **Neutral** no es rival de nadie. Se guardan dentro del juego.

## Scripts sin límites: listas, texto, funciones con resultado, guardar datos y apartado Técnico
Todo esto funciona igual en el editor, en la página `.html`, en el APK y en el `.exe` nativo (C++).
- **Elegir por grupos**: al tocar el atributo o el comando de un bloque se abre un panel con **grupos a la izquierda**
  (Básico, Coordenadas, Tamaño, Movimiento, Apariencia… / Juego, Sonido, Cámara, Objetos, Datos guardados, **Técnico**) y las opciones
  a la derecha. La paleta de bloques y el panel de "valores" también van **por pestañas**, una categoría a la vez.
- **Tipos de variable**: al crear una variable global eliges **número**, **texto** o **lista** (la lista se escribe `a, b, c`).
- **Listas** (las posiciones empiezan en 1; `-1` es la última): crear `Lista [ … ]` · añadir / añadir al inicio / insertar / cambiar /
  quitar en posición / quitar valor / quitar todos / vaciar / mezclar / ordenar / invertir · `Elemento # de` · largo, ¿contiene?, posición de,
  al azar, primero, último, unir con, suma, mínimo, máximo, promedio, copia, ordenada, invertida, cuántas veces, solo objetos vivos ·
  **Para cada elemento de la lista** (con su número de vuelta) · **Lista de objetos** (todos / de un equipo / con un nombre / de un recurso).
- **Texto**: mayúsculas, minúsculas, quitar espacios, letra #, trozo de … a …, ¿contiene?, ¿empieza / termina con?, posición de,
  reemplazar, partir en lista, repetir, con N decimales, rellenar con ceros, largo, ¿es un número?, y **¿qué tipo es?**.
- **Funciones que devuelven un valor**: el bloque *Resultado de la función* se usa dentro de cualquier hueco (por ejemplo
  `Establecer vida = Resultado de "daño" (5, 2)`). Las funciones reciben **Valor, Valor 2 y Valor 3**. Transmitir también puede llevar un **Valor**.
- **Variables del objeto** (`📦 nombre`): cada copia de un objeto guarda la suya (Atributo → Variables del objeto → Nueva).
- **Guardar datos** (siguen ahí aunque cierres el juego): Guardar dato, Dato guardado (con valor si no existe), ¿Existe?, Borrar (`*` = todos).
  En el navegador/APK se guardan en el equipo; en el `.exe` van en `%APPDATA%\Forja2D\guardados\<juego>.json`.
- **Técnico**: límite de **FPS**, **resolución** del juego, **pantalla completa**, **velocidad del juego** (cámara lenta / rápida),
  **pausa** (los scripts siguen para hacer un menú de pausa), **mostrar FPS**, **suavizar imágenes** (o pixel art nítido), **cursor** visible u oculto,
  abrir una página web y *Objeto en la posición*. Y para leer: FPS actuales, resolución, velocidad, pausa, pantalla completa,
  **ratón / dedo** (X, Y, presionado; clic derecho = tecla `Mouse2`), **fecha y hora** (año, mes, día, día de la semana, hora, minuto, segundo, reloj).
- **¿Puede ver a?**: verdadero si no hay nada sólido entre los dos objetos (sirve para enemigos que te ven solo si no hay paredes).
- **Varios bloques a la vez**: Ctrl/Mayús + clic en bloques, **Mayús + arrastrar** un recuadro, o el botón **Seleccionar** (en el celular).
  **Clic derecho** (o mantener presionado) → Copiar, Cortar, Duplicar, Pegar debajo, Sacar, Borrar. Teclas: Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+D, Supr, Ctrl+A.
  Lo copiado se puede pegar en **otro script u otro objeto**.
- **Bloques y valores sueltos**: arrastra un bloque o un valor (agárralo del borde o de su ▾) a un lugar vacío y queda **suelto**,
  fuera del script: no hace nada, solo sirve para tener orden o guardarlo para luego. Muévelo de su etiqueta «suelto», o arrástralo de vuelta a un
  hueco/script. Clic derecho sobre un valor: copiar, cortar, pegar, sacar o vaciar el hueco. Con **Ctrl** al arrastrar un valor se copia.
- **Los huecos solo ofrecen lo que cabe**: en un *Si* solo salen valores de verdadero/falso (comparaciones, «y», «o», teclas, variables…), no números ni textos sueltos.
- **Scripts dentro de scripts** (📜 Script, pestaña «Scripts dentro»): un bloque con su propio cuerpo que corre aparte —
  **al mismo tiempo** (no espera al resto), **cada X segundos**, **al recibir un mensaje** (con Mensaje, Emisor y Valor) o **al tocar a** otro objeto
  (con Colisionador). Ve las variables locales del script donde está. Funciona en el editor, HTML, APK y `.exe`.
- **Varios scripts con nombre en un mismo evento**: junto a cada evento (por ejemplo «Cuando se crea el objeto») hay un botón **+**
  que crea otro script con nombre para ese evento; todos corren a la vez cuando pasa el evento. Menú ⋯: editar, cambiar nombre, duplicar, subir, borrar.
  (Los **Disparadores** de abajo también permiten muchos scripts con nombre y botón ON/OFF.)
- **Sonidos y músicas propios**: al elegir cualquier sonido aparece «Mis sonidos y músicas» con **＋ Importar (mp3, ogg, wav)**
  (clic derecho: cambiar nombre o quitar). Se guardan en el equipo (IndexedDB, no llenan el espacio del juego) y van dentro del `.forja`, HTML, APK y `.exe`.
- **Sonido con distancia**: componente **Fuente de sonido** (sonido, empezar al aparecer, repetir, volumen, «se oye hasta X casillas»): suena más
  fuerte cerca del jugador y deja de oírse al alejarse. Comandos: *Reproducir sonido desde este objeto* y *Fuente de sonido: sonar / parar*.
- **Músicas con variable**: en **Ajustes del mapa → Músicas → ＋ Música** eliges la canción; se crea una **variable con su nombre** (`musica1`).
  Cualquier script la controla: `Establecer 🌐musica1 = "pausa"` / `"sonando"` / `"apagada"` (pausa y continúa donde se quedó), o el comando
  Sistema → **Música** (sonar desde el inicio, continuar, pausar, apagar) y **Volumen de la música**. Si no se repite, al terminar la variable pasa a "apagada".
- **Interfaz (UI) igual que el mapa**: al editar una interfaz salen las mismas pestañas que en el mapa (UI, Deco, Actor, Prop, Item, Weapon) y se pinta igual:
  con cuadrícula y arrastrando para poner varios. Todo lo que pongas ahí queda **fijo a la cámara** en el juego. Los botones/textos de UI se siguen poniendo libres (sin cuadrícula).
- **Hojas de sprites (sprite sheets)**: Añadir → **Importar hoja de sprites**. Detecta sola columnas y filas (o pones el tamaño del cuadro en px,
  margen y espacio), salta cuadros vacíos y puede crear **una animación por fila** (fila 1 = principal, las demás caminar, saltar, caer…). Funciona en HTML, APK y `.exe`.
- **Seleccionar varios objetos en el mapa**: herramienta **⬚** (o tecla S) → arrastra un recuadro o toca objetos para sumarlos; con la mano: Mayús/Ctrl + clic o Mayús + arrastrar.
  Arrastra uno de los elegidos para mover todos. **Clic derecho**: copiar, cortar, duplicar, voltear, pegar aquí, seleccionar todo, borrar. Teclas Ctrl+C/X/V/D/A y Supr.
  En el celular: barra amarilla (copiar ✂ ⧉ borrar) y con ⬚ toca un lugar vacío para «Pegar aquí». Se puede pegar en otro mapa. (Copia objetos, no tiles.)
- **Colores de los bloques**: azul los normales (Si, Establecer, Crear, Repetir, Para cada…), naranja los que esperan o se repiten
  solos (Por siempre, Mientras, Espera, Llamar función, Cambio gradual con «esperar»), rojo Salida, morado herramientas (consola, grupo), verde scripts.
- **Celular más rápido**: el lienzo del editor solo se dibuja cuando hace falta (antes se redibujaba 60 veces por segundo sin parar),
  los juegos usan menos píxeles en pantallas muy densas, y el historial de deshacer no llena la memoria.
- **Sumas**: `"5" + "3"` da **8** (si los dos parecen números se suman; si no, se juntan como texto: `"Puntos: " + 3`), y `0.1 + 0.2 = 0.3` es verdadero.

## Dibujar y animar
Todo se dibuja y anima en **una sola pantalla**, igual en todos lados (botón de lápiz, "Dibujar", "Editar imagen", "Editar cuadros"):
- **Arriba**: cerrar (pregunta si guardar), importar (imagen en el cuadro, imágenes o GIF como cuadros nuevos, imagen tal cual), deshacer / rehacer, ajustes y **Listo**.
- **Debajo de la barra**: las animaciones del objeto (principal, caminar, …) y "+ Nueva animación"; tocas una para dibujarla.
- **Lienzo**: zoom con la rueda o dos dedos, mover la vista con clic derecho o dos dedos. Botones ⏮ ▶ ⏭ para ver la animación.
- **Herramientas**: lápiz (Píxel o Normal, tamaño, espejo), goma, cubeta, figuras (línea, rectángulo, círculo, rellenos o no), seleccionar (mover, voltear X/Y, borrar, copiar), color y gotero. Atajos en PC: B, E, G, U, M, I, Ctrl+Z, Ctrl+Y, espacio = reproducir, ← → = cuadro.
- **Colores**: la fila de la paleta (el engranaje añade colores; clic derecho quita uno).
- **Cuadros**: la tira de abajo; el **+** añade uno vacío; tocar el cuadro ya elegido abre Copiar / Mover / Limpiar / Borrar. Se ven los cuadros anteriores en transparente (piel de cebolla).
- **Ajustes**: nombre de la animación, intervalo entre cuadros, repetir, cuadrícula, líneas auxiliares, piel de cebolla y tamaño del lienzo (escalar o sin escalar).
- Se guarda solo como píxeles si es pixel art; si no, como imágenes (cualquier tamaño). Las hojas de sprites se separan en cuadros al abrirlas.

## Editar objeto
- Al tocar el engranaje de un recurso se abre **Editar objeto**: el objeto solo sobre un fondo gris con cuadrícula, el inspector abajo (o a la derecha en PC), la X para cerrar, el engranaje de opciones y el botón verde **Listo**. Puedes arrastrar la vista y hacer zoom con la rueda o con dos dedos.
- **Ajustar** (botón azul bajo el objeto): punto verde = **centro del objeto** (ancla; el objeto gira y se voltea desde ahí, se pega a las esquinas y al medio), esquinas amarillas = escalar, esquinas azules = girar de 10° en 10°. Abajo: Escala X / Y, candado de proporción, Rotación, Centro X / Y, Voltear X, Voltear Y, Centrar, Restablecer y Confirmar.
- **Forma (colisión)** en Atributos básicos: Rectángulo, Círculo o Personalizado (polígono de hasta 16 puntos), con el botón verde para editarla sobre el objeto (asas en las esquinas, arrastrar dentro para mover, tocar un punto para quitarlo, tocar el + de un lado para añadir). La línea verde es el cuerpo: con ella choca, pisa el suelo y recibe golpes. Los números de desplazamiento y tamaño se pueden escribir.
- **Detector de colisión** tiene su propia **Forma** (línea naranja): puede ser más grande o distinta al cuerpo, por ejemplo un círculo para detectar al jugador desde lejos.

## Animaciones
- **Movimiento → Animación**: en el componente Movimiento toca "🎞 Animación" y elige qué animación va en cada momento: quieto, correr, saltar, caer, quieto en escalera, subiendo escalera y trepando pared. Cada casilla muestra la animación en movimiento.
- **Por dirección (RPG / Undertale)**: activa "Animaciones por dirección" y pon quieto/caminar para arriba, abajo, izquierda y derecha. Si no pones izquierda, usa la derecha volteada; arriba/abajo nunca se voltean.
- **Bloques**: "Reproducir animación" (en Objetos, para cualquier objeto) con modo *en bucle*, *una vez y quedarse en el último cuadro* o *una vez y volver a la automática*; "Detener animación" (congela el cuadro), "Continuar animación" y "Animación automática".
- **GIF**: importa GIF animados (lector propio). Desde "Nueva animación → Desde un GIF", desde el pintor ("Importar GIF") o "+ GIF" en los cuadros de una animación. Se respeta la velocidad del GIF.
- **Editar imágenes importadas**: las imágenes "tal cual" (PNG/JPG/GIF de cualquier tamaño) se abren en un editor de imagen a resolución completa: lápiz, goma, cubeta con tolerancia, gotero, pincel suave para HD, deshacer/rehacer, voltear, girar, cambiar tamaño, recortar lo transparente y quitar el fondo de un color. Zoom con rueda o dos dedos. Las animaciones de imágenes tienen "🖌 Editar cuadros" para editar, ordenar, duplicar o borrar cada cuadro.

## Exportar tus juegos
En "Mis juegos" → ⋮ (o tocando el nombre del juego en el editor → Exportar):
- **Windows (.exe)** — juegos 2D: se crea **un solo archivo .exe** con un **motor propio en C++**
  (OpenGL + Win32). No usa HTML ni navegador por dentro: abre **un solo proceso**, arranca al
  instante, pesa unos 2 MB + tus dibujos y sonidos, y funciona en cualquier Windows 7/8/10/11 de 64 bits sin instalar nada.
  - En el menú de exportar eliges el **icono del juego** (se ve en el archivo, la ventana y la barra de tareas) y si abre en **pantalla completa**.
  - Teclas: F11 o Alt+Enter = pantalla completa, Esc = salir de pantalla completa.
  - Todavía no incluye: física realista (Cuerpo rígido), esqueletos/muñecos de trapo y el control de diapositivas. Si tu juego los usa, te avisa antes de exportar.
  - El código del motor está en `tools/jugador/` (`compilar.sh`, con MinGW-w64).
- **Android / Mac / Linux / Windows**: crea un .zip con un proyecto que GitHub compila
  gratis para las 4 plataformas a la vez (.apk, .dmg, .AppImage/.deb, .exe). Instrucciones dentro.
- **Página (.html)**: se juega en cualquier navegador.

## Rendimiento
Probado con un nivel de 400×40 celdas, 5.400 tiles y 2.500 objetos (300 enemigos):
60 FPS estables. Solo se actualiza lo que está cerca de la cámara (se puede cambiar en
Escena → "Actualizar todo el mapa", o por objeto con "Siempre activo"), solo se dibuja
lo que se ve y al exportar solo se incluyen los recursos que el juego usa.

## Controles del editor
- Toca un recurso del panel y toca/arrastra en la escena para ponerlo.
- ✋ mover/seleccionar (M) · borrador (E) · Ctrl+Z / Ctrl+Y · F5 probar.
- Dos dedos (o rueda / clic derecho) = zoom y mover la vista.
- Mantén pulsado un recurso = Duplicar / Borrar.
- Toca el nombre del mapa (arriba) = ajustes del mapa.

## Jugando
Teclado: flechas, Espacio = A (saltar), X = B (disparar). En celular salen
botones en pantalla. Exportar → `.html` se juega en cualquier navegador.

Los juegos se guardan solos en el dispositivo. Para pasarlos de PC a celular:
⋮ → Exportar proyecto (.forja) y en el otro: Importar.

## Shaders (efectos de pantalla)
Ajustes del mapa → **Shaders** → ＋ Shader. Elige un preset (Blanco y negro, Sepia, TV vieja, Ondas, Glitch, Daño...) o pulsa ✎ para escribir GLSL con vista previa en vivo.

Tu código define `vec4 efecto(vec2 uv)` y puede usar:
- `pantalla(uv)` → color del juego en esa posición
- `tiempo` (segundos), `resolucion` (px), `raton` (0..1)
- `var_<nombre>` → cada variable global del juego (número)

Varios shaders se aplican en cadena (de arriba a abajo). Desde scripts: Sistema → Técnico → "Shader: encender / apagar".
Funciona en el editor, HTML, APK, .exe nativo (OpenGL). El preset "Daño" usa una variable `vida`.

## Multijugador (crear partida / unirse por puerto)
Ajustes del juego → **Multijugador** → Activar. Al jugar sale una sala:
- **Crear partida**: se abre un puerto al azar (o el que pongas fijo) y se muestra grande, p. ej. `43125`.
- **Unirse**: escribe ese puerto. En la misma Wi-Fi la partida se encuentra sola; desde otra red escribe `IP:puerto` (el anfitrión debe abrir ese puerto TCP en su router).
- Cada jugador ve a los demás con su personaje (el que sigue la cámara, o el que elijas).
- Variables con 🌐: se comparten entre todos.
- Componente **Sincronizado en red**: lo controla el anfitrión y todos lo ven igual (si un invitado lo golpea o destruye, se le avisa al anfitrión).
- Sistema → Multijugador: enviar mensajes a los otros (llegan como "Al recibir mensaje"), abrir la sala, salir. Mensajes automáticos: `jugador_entra` / `jugador_sale` (Valor = número del jugador).
- Funciona en la app de PC, el .exe nativo, el .exe de carpeta y Android, y todos pueden jugar juntos. En una página .html del navegador no (el navegador no puede abrir puertos). Protocolo: TCP (un JSON por línea) + descubrimiento UDP 47777. La primera vez Windows pregunta si dejas pasar el juego por el firewall: acepta "redes privadas".

## Variables que cambian poco a poco
Bloques → **Cambio gradual**: "En 2 seg subir/bajar 🌐 variable a 10 (curva…)". Con "sumando" sube/baja esa cantidad desde el valor actual. "Esperar hasta el final" hace que el script siga cuando termine. Sirve para variables globales y locales (ideal para controlar shaders con `var_nombre`).

## Animaciones de efecto (rebote y más)
Bloques → **Animaciones (rebote y más)** o Comando → Apariencia → "Efecto". Son solo visuales (no mueven la colisión):
rebotar, aplastar, liga elástica, golpe, latido, latido doble, respirar, temblar, sacudir, parpadear, dar vueltas, girar como moneda, saltito, flotar, balancearse, ¡tadá!, dar círculos, retroceso, aparecer inflándose / encogiéndose, aparecer / desaparecer con fundido, caer y rebotar.
"Repetir sin parar" lo deja en bucle (ideal para flotar, respirar o latir); "Detener efectos" lo quita.

## Teclas: simular y "mientras NO se mantiene"
- Bloque **Simular tecla** (Teclado): tocar una vez / mantener presionada / soltar. Cuenta como si el jugador la tocara (mueve al jugador, dispara "Al presionar", etc.). Útil para botones propios en pantalla o cinemáticas.
- Modo **"Mientras NO se mantiene"** en los bloques de tecla y en los eventos: se repite mientras esa tecla esté suelta.

## Colores de los bloques
- **Un bloque**: mantenlo apretado (o clic derecho) y toca **Color**. Elige uno de la paleta u "Otro color". Si tienes varios seleccionados, se pintan todos. "Quitar color" lo deja como estaba. El color solo sirve para ordenarte: no cambia lo que hace el bloque, y se guarda con el juego.
- **Todos los bloques de un tipo**: en el editor de scripts, **Ajustes > Colores de los bloques**. Puedes cambiar el color de los normales, las esperas y ciclos, la salida, las herramientas y los scripts. Esto se guarda en tu equipo, no en el juego. "Volver a los colores de Forja" lo deja como al principio.
- Si el color es oscuro, el texto del bloque se pone blanco solo.

## El 3D se quitó
- Forja 2D vuelve a ser solo 2D: ya no hay editor 3D, ni motor 3D, ni opción "3D" al crear un juego.
- Los juegos 3D que tenías dejan de aparecer en "Mis juegos" y no se pueden importar.

## Programar en C# (como en Unity)
Hay tres niveles:
- **C# simple**: en cualquier script de bloques toca el botón **</> Código** (columna derecha) > **Ver estos bloques en C#**. Ves los mismos bloques escritos en C# y puedes editarlos; con **⇄ Pasar a bloques** vuelven a ser bloques. Lo que no tiene forma en C# queda como `Bloque(@"…")` para no perder nada.
  Ejemplos: `this.x += 1;`, `Global.puntos += 1;`, `this.say("Hola", 2);`, `this.Mover.jump(300);`, `Sistema.win("¡Ganaste!");`, `yield return new WaitForSeconds(1);`, `foreach (var e in Objetos("equipo", "enemigo")) { … }`.
- **C# avanzado (Unity)**: en el inspector de un objeto toca **＋ Código** y elige C#. Se crea una clase `MonoBehaviour` con `Start()` y `Update()` que corre en cada copia del objeto. Hay `transform`, `gameObject`, `GetComponent<Rigidbody2D>()`, `Input.GetAxis/GetKey/GetKeyDown`, `Time.deltaTime`, `Vector2/Vector3`, `Mathf`, `Random.Range`, `OnCollisionEnter2D/OnTriggerEnter2D`, `Instantiate("NombreDelObjeto", posición)`, `Destroy`, corrutinas (`IEnumerator` + `yield return new WaitForSeconds`), `Invoke`, `PlayerPrefs`, `SceneManager.LoadScene`, `Physics2D.Raycast`, `Camera.main.ScreenToWorldPoint`, `Debug.Log` (sale en la pantalla del juego).
  El mismo script se puede poner en varios objetos (＋ Código → elegir uno que ya existe).
  Para usar lo de Forja: `Global.puntos`, `GetComponent<Hper>().hp`, `GetComponent<Mover>().jump(300)`, `Forja.Ganar("…")`, `Forja.Sonido("moneda")`. Los bloques pueden llamar a métodos públicos de C# con el bloque "Llamar función".
- **C# complejo**: el resto del lenguaje — `List`, `Dictionary`, `HashSet`, `Queue`, `Stack`, LINQ (`Where`, `Select`, `OrderBy`…), clases propias, herencia, `abstract`/`virtual`/`override`, interfaces, `enum`, `struct`, propiedades, `static`, sobrecargas, `ref`/`out`, tuplas, lambdas, `Func`/`Action`, eventos, `switch` con patrones y `when`, `switch` con `=>`, `try/catch/finally`, textos con `$"{x:F2}"`, `StringBuilder`, matrices `int[,]`.
- El editor tiene colores, números de línea, autocompletado, barra de símbolos en el celular, **📖 Ayuda** con ejemplos de los tres niveles, y marca los errores con su línea (igual que Unity, un error en cualquier script se muestra al probar).
- Diferencias con Unity: la posición está en casillas y la Y crece hacia arriba (como en Unity); `OnCollisionEnter2D` y `OnTriggerEnter2D` se llaman cuando dos objetos se tocan; no hay escenas con objetos hijos ni prefabs: `Instantiate` usa el nombre de un objeto de tu juego.
- El `.exe` de un juego con C# se crea con la versión web del motor (el nativo en C++ sigue siendo para juegos solo con bloques). El HTML y el APK funcionan igual.

## Programar en Python, Java o C++
En el editor de bloques toca el botón **</> Código** (columna derecha) y luego **Nuevo script**, o en el inspector del objeto toca **＋ Código**. Elige el lenguaje: **C#**, **Python**, **Java** o **C++**. Todos usan lo mismo de Unity (`Start`, `Update`, `transform`, `Input`, `Time`, `GetComponent`, `OnCollisionEnter2D`, `Instantiate`, corrutinas…) y se pueden mezclar en el mismo juego, incluso en el mismo objeto.
- **Python** (`.py`): `class Jugador(MonoBehaviour):` con `def Start(self):`. Hay `print`, f-strings, listas, diccionarios, `range`, `for … in`, list comprehensions, `try/except`, `with`, `lambda`, `random`, `math`, `yield WaitForSeconds(1)` para esperar. Los números funcionan como en Python (`7 / 2` da `3.5`, `7 // 2` da `3`).
- **Java** (`.java`): `public class Jugador extends MonoBehaviour { … }`. Hay `System.out.println`, `ArrayList`, `HashMap`, `HashSet`, `Math`, `String.format`, for-each, `Arrays`, `Collections`, y `GetComponent(Rigidbody2D.class)`.
- **C++** (`.cpp`): `class Jugador : public MonoBehaviour { public: void Start() override { … } };`. Hay `cout << … << endl`, `vector`, `map`, `set`, `auto`, `->` y `::` (`Input::GetAxis`, `transform->position`), `GetComponent<Rigidbody2D>()`.
- Cada lenguaje tiene su **📖 Ayuda** con ejemplos y sus colores. Por dentro, Forja pasa el código a C# y lo corre con el mismo motor, así que los errores salen con la línea de tu archivo.
- Es "Python/Java/C++ al estilo Unity" para hacer juegos: no hay librerías externas (no hay `pip`, ni archivos `.h` propios, ni `malloc`).

## Forja Bloques para Unity
En la carpeta `unity/` está **ForjaBloques_para_Assets.zip**: un paquete para programar objetos de Unity con bloques al estilo Forja, en 2D y 3D, sin escribir código.
- Para instalarlo (sirve en Unity 6), descomprime el zip y arrastra la carpeta `ForjaBloques` dentro de la carpeta `Assets` de tu proyecto. La ventana se abre en *Window > Forja > Editor de bloques*. (El `.unitypackage` daba error al importar en Unity 6, por eso se cambió.)
- Para pasar bloques de Forja a Unity, en Forja abre un script y toca **Ajustes > Copiar para Unity**. En Unity toca **Pegar desde Forja**.
- Con el botón **Ver C#** ves tus bloques escritos como un script normal de Unity, y puedes guardarlo como `.cs`.
Las instrucciones completas están en `unity/ForjaBloques/LEEME.md`.
