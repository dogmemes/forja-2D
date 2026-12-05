#!/bin/sh
# Compila el reproductor nativo de Forja 2D (jugador.exe) con MinGW-w64.
# En Windows también sirve desde MSYS2:  pacman -S mingw-w64-x86_64-gcc
set -e
cd "$(dirname "$0")"
x86_64-w64-mingw32-windres res.rc -O coff -o res.o
x86_64-w64-mingw32-g++ -std=c++17 -O2 -municode -mwindows -static -o ../../app/jugador.exe platform_win.cpp rt.cpp res.o -lopengl32 -lgdi32 -lwinmm -lws2_32 -liphlpapi
rm -f res.o
echo "Listo: app/jugador.exe"
