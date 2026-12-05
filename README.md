<h1 align="center"><img src="arte/forja2d-logo.svg" alt="" height="120"><br>Forja 2D</h1>

<p align="center">
  <strong>Un editor de juegos 2D para PC y Android, en español.<br>
  Dibuja tus personajes, arma niveles y prográmalos con bloques, C#, Python, Java o C++.</strong>
</p>

<p align="center">
  <a href="https://github.com/dogmemes/forja-2D/actions/workflows/build.yml"><img alt="Compilación" src="https://github.com/dogmemes/forja-2D/actions/workflows/build.yml/badge.svg?branch=main"></a>
  <img alt="Plataformas: Windows y Android" src="https://img.shields.io/badge/editor-Windows%20%7C%20Android-1aa7ff">
  <img alt="Exporta a Windows, Android, Mac, Linux y web" src="https://img.shields.io/badge/exporta-Windows%20%7C%20Android%20%7C%20Mac%20%7C%20Linux%20%7C%20Web-7ff7c4">
  <img alt="En español" src="https://img.shields.io/badge/idioma-espa%C3%B1ol-ffd43b">
</p>

<p align="center">
  <a href="#descargar">Descargar</a> ·
  <a href="#qué-es-forja-2d">Qué es</a> ·
  <a href="#un-recorrido-por-el-editor">Recorrido</a> ·
  <a href="#programar">Programar</a> ·
  <a href="#exportar-tus-juegos">Exportar</a> ·
  <a href="#compilar-tú-mismo">Compilar</a> ·
  <a href="LEEME.md">Manual completo</a>
</p>

<p align="center"><img src="docs/jugando.png" alt="Un juego de plataformas hecho con Forja 2D, en marcha" width="90%"></p>

---

## Descargar

1. Entra a [**Actions**](https://github.com/dogmemes/forja-2D/actions/workflows/build.yml) y abre la última compilación con ✅.
2. Abajo, en **Artifacts**, descarga:
   - **Forja2D-Windows**: instalador (`Forja 2D Setup … .exe`) y versión portable (se abre sin instalar).
   - **Forja2D-Android**: `Forja2D.apk` para el celular (Android 7 o más nuevo). La primera vez, permite «instalar apps de origen desconocido».

> Windows puede mostrar «Windows protegió tu PC» porque el programa no tiene una firma pagada: toca **Más información > Ejecutar de todas formas**.

## Qué es Forja 2D

Forja 2D es un editor para hacer juegos 2D **sin experiencia previa**, pero sin techo para quien ya sabe programar:

- 🧱 **Arma niveles** pintando tiles y poniendo personajes, enemigos, monedas y decoración, con capas.
- 🎨 **Dibuja y anima** tus propios sprites en pixel art (o importa PNG y GIF).
- 🧩 **Programa con bloques de colores**, o escribe **C#** (como en Unity), **Python**, **Java** o **C++**.
- ▶️ **Prueba al instante** con un botón, en el mismo editor.
- 📦 **Exporta** a Windows (.exe de un solo archivo), Android (.apk, incluso desde el propio celular), Mac, Linux y página web.
- 🌐 **Multijugador** por red local o internet.
- 🖌️ **La interfaz es tuya**: temas y colores a tu gusto.

Todo lo que trae es propio: el código, los íconos, los dibujos de fábrica ([`arte/`](arte)) y los 98 sonidos, sintetizados con [`tools/gen_sonidos.py`](tools/gen_sonidos.py).

## Un recorrido por el editor

### Tus proyectos, estilo Unity Hub
Todos tus juegos en una lista o en tarjetas con portada, con buscador y orden. Cada uno tiene botones para **abrir su carpeta**, **jugar** y más opciones (cambiar la portada, duplicar, exportar, borrar). En PC, cada juego se guarda en su propia carpeta en `Documentos\Forja 2D\`.

<p align="center"><img src="docs/proyectos.png" alt="La pantalla de proyectos" width="90%"></p>

### Nuevo proyecto con plantillas
Elige una plantilla con imagen (**Plataformas 2D**, **Vista desde arriba (RPG)** o **Varios niveles**), su versión (con ejemplo o vacía), el nombre, dónde guardarlo y, si quieres, una portada propia.

<p align="center"><img src="docs/nuevo.png" alt="Nuevo proyecto con plantillas" width="90%"></p>

### El tablero de mapas
Cada juego tiene sus mapas (niveles) y sus interfaces (menús, HUD). Desde aquí los creas, los ordenas y eliges con cuál empieza.

<p align="center"><img src="docs/tablero.png" alt="El tablero de mapas de un juego" width="90%"></p>

### El editor de niveles
Abajo, el panel con **Tile / Deco / Actor / Prop / Item / Weapon**: tocas un recurso y lo pintas o lo pones en la escena. A la derecha, Ajustes, Datos (variables), UI, Guardar y **Probar**. Funciona con mouse y con los dedos (dos dedos = zoom y mover).

<p align="center"><img src="docs/mapa.png" alt="El editor de niveles de plataformas" width="90%"></p>

También sirve para juegos **vistos desde arriba**, sin gravedad, para RPG, aventuras tipo Zelda o laberintos:

<p align="center"><img src="docs/rpg.png" alt="Un mapa de RPG visto desde arriba" width="90%"></p>

### Dibujar y animar (pixel art)
Lápiz, goma, cubeta, figuras, selección, gotero y paleta, con piel de cebolla, varias animaciones por objeto (quieto, caminar, saltar…), importación de PNG y GIF y huesos para animar por partes.

<p align="center"><img src="docs/pixelart.png" alt="El editor de pixel art" width="90%"></p>

### Editar objeto
Cada recurso tiene su ficha: nombre, equipo (jugador, enemigo, NPC…), tamaño, forma de colisión (rectángulo, círculo o polígono), capa, animaciones, física, vida y sus scripts.

<p align="center"><img src="docs/objeto.png" alt="La ficha de un objeto" width="90%"></p>

### Probar el juego
Un botón y se juega ahí mismo (es la imagen de arriba de todo): teclado (flechas, Espacio, X) o botones en pantalla en el celular. Con puntos, vidas, enemigos y la bandera de meta del nivel de ejemplo.

## Programar

### Con bloques
Scripts con bloques de colores que se arman tocando o arrastrando: eventos («al tocar al jugador», «al presionar tecla», «cada cuadro»…), variables, listas, funciones, ciclos, condiciones, cámara, sonido, efectos (rebote, latido, parpadeo…), cambios graduales, guardar partida y más. Cada bloque se puede **pintar del color que quieras** para ordenarte.

<p align="center"><img src="docs/bloques.png" alt="El editor de bloques" width="90%"></p>

### Con código: C#, Python, Java o C++
Si vienes de Unity, escribe C# como siempre (`MonoBehaviour`, `Update`, `OnCollisionEnter2D`, `Input.GetKey`, `Time.deltaTime`…). También puedes usar Python, Java o C++ con la misma API. El editor de código tiene colores, ayuda, revisión de errores y una barra de símbolos para escribir cómodo en el celular.

<p align="center"><img src="docs/codigo.png" alt="El editor de código con un script en C#" width="90%"></p>

```csharp
using UnityEngine;

public class Jugador : MonoBehaviour
{
    public float velocidad = 6f;

    void Update()
    {
        float h = Input.GetAxis("Horizontal");
        transform.Translate(h * velocidad * Time.deltaTime, 0, 0);
    }
}
```

## La interfaz a tu gusto
En **Apariencia** eliges un tema (Forja, Noche, Bosque, Lava, Chicle), cambias cada color por separado y ajustas el tamaño de toda la interfaz. Se aplica al tiro y se guarda.

<p align="center">
  <img src="docs/apariencia.png" alt="La ventana de Apariencia" width="49%">
  <img src="docs/tema.png" alt="La pantalla de proyectos con el tema Bosque" width="49%">
</p>

## Exportar tus juegos
Desde **⋯** en la lista de proyectos:

| Destino | Qué sale |
|---|---|
| **Windows** | Un solo `.exe` con un motor propio en C++ (OpenGL): arranca al instante, pesa unos 2 MB más tus dibujos y sonidos, y no necesita instalar nada. |
| **Android** | Un `.apk` con su nombre, ícono y orientación. ¡Se puede crear desde el mismo celular! |
| **Android, Mac, Linux y Windows** | Un proyecto que GitHub compila gratis para las 4 plataformas a la vez. |
| **Página web** | Un `.html` que se juega en cualquier navegador. |
| **Proyecto `.forja`** | El juego completo (con sonidos) para pasarlo a otro equipo o al celular. |

## Más cosas que trae
- **Capas** con sus propios objetos, partículas y orden de dibujo.
- **Shaders** de pantalla (blanco y negro, TV vieja, glitch, daño…) o escritos por ti en GLSL, controlados con variables del juego.
- **Multijugador**: crear partida o unirse por puerto, variables compartidas y objetos sincronizados.
- **Interfaces** (menús, HUD, botones) que se diseñan igual que un mapa.
- **Rendimiento**: probado con 5.400 tiles y 2.500 objetos a 60 FPS.
- **Tus propios dibujos de fábrica**: redibuja los PNG de [`arte/`](arte) y corre `python tools/empaquetar_arte.py`.

El detalle de todo está en el [manual (LEEME.md)](LEEME.md).

## Compilar tú mismo

**PC** (necesita Node.js 20):

```sh
npm install
npm start            # abre el editor
npm run build:win    # instalador y .exe portable en dist/
```

**Android** (sin Android Studio ni Gradle):

```sh
sudo apt install aapt zipalign apksigner dalvik-exchange libandroid-23-java openjdk-17-jdk-headless
sh android/build.sh  # crea Forja2D.apk
```

La primera vez se crea `android/forja.keystore`, la llave que firma el APK. **Guárdala**: sin la misma llave, el celular no deja actualizar la app encima de la anterior. No se sube al repositorio.

Cada vez que se sube un cambio a `main`, GitHub compila las dos versiones solo ([`.github/workflows/build.yml`](.github/workflows/build.yml)).

## Estructura

| Carpeta | Qué tiene |
|---|---|
| [`app/`](app) | El editor (HTML, CSS y JavaScript), el motor de juego y la versión de PC (Electron) |
| [`android/`](android) | La app de Android en Java, sin librerías, y su compilador |
| [`tools/jugador/`](tools/jugador) | El motor nativo en C++ de los `.exe` exportados |
| [`arte/`](arte) | Los dibujos de fábrica en PNG y el logo |
| [`tools/`](tools) | Generadores de sonidos, íconos y arte |
| [`unity/`](unity) | *Forja Bloques* para usar los bloques de Forja dentro de Unity |

## Proyecto hermano
[**Forja 3D**](https://github.com/dogmemes/forja-3D): el mismo estilo y la misma forma de programar, en un motor 2D y 3D completo.

## Licencia
© alias. Todos los derechos reservados, salvo que se indique otra cosa.
