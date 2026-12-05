<h1 align="center"><img src="arte/forja2d-logo.svg" alt="" height="110"><br>Forja 2D</h1>

<p align="center"><strong>Editor de juegos 2D para PC y Android, en español.<br>Dibuja tus personajes, arma niveles y programa con bloques, C#, Python, Java o C++.</strong></p>

<p align="center">
  <a href="https://github.com/dogmemes/forja-2D/actions/workflows/build.yml"><img alt="Compilación" src="https://github.com/dogmemes/forja-2D/actions/workflows/build.yml/badge.svg?branch=main"></a>
</p>

<p align="center"><img src="docs/proyectos.png" alt="La pantalla de proyectos de Forja 2D" width="90%"></p>

## Qué trae
- **Proyectos estilo Unity Hub**: lista o tarjetas con portada, buscador, plantillas con imagen (plataformas, vista desde arriba, varios niveles) y una carpeta en `Documentos\Forja 2D` por juego.
- **Editor de niveles** con capas, tiles, decoración, personajes, objetos y armas.
- **Pixel art** con animación, huesos y partículas.
- **Programación**: bloques de colores (con colores a tu gusto), C#, Python, Java o C++.
- **Exporta** a Windows (.exe), Android (.apk), Mac, Linux y web (.html), y tiene multijugador.
- **Apariencia**: temas y colores de la interfaz a tu gusto.
- Todo es propio: código, íconos, dibujos de fábrica (`arte/`) y sonidos (`tools/gen_sonidos.py`).

## Descargar
En [Actions](https://github.com/dogmemes/forja-2D/actions/workflows/build.yml), abre la última compilación que terminó bien y descarga **Forja2D-Windows** o **Forja2D-Android** en *Artifacts*.

## Compilar tú mismo
- **PC**: `npm install` y después `npm start` (probar) o `npm run build:win` (instalador y .exe portable en `dist/`).
- **Android**: `sh android/build.sh` (necesita `aapt`, `zipalign`, `apksigner`, `dx` y `android.jar`, ver el archivo). La primera vez crea `android/forja.keystore`, la llave con que se firma el APK: guárdala, porque sin la misma llave el celular no deja actualizar la app.

Más detalles de cada función en [LEEME.md](LEEME.md).

## Licencia
© alias. Todos los derechos reservados, salvo que se indique otra cosa.
