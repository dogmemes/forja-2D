// Lanzador de juegos exportados con Forja 2D.
// Abre "datos\<este mismo nombre>.exe" y se cierra, así en la carpeta del juego
// solo se ve el ejecutable, un texto y la carpeta "datos" (como GameMaker).
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <wchar.h>
int WINAPI wWinMain(HINSTANCE h, HINSTANCE p, LPWSTR cmd, int show) {
  wchar_t self[MAX_PATH], dir[MAX_PATH], name[MAX_PATH], target[MAX_PATH * 2], work[MAX_PATH * 2], line[MAX_PATH * 4];
  GetModuleFileNameW(NULL, self, MAX_PATH);
  wcscpy(dir, self); wchar_t *s = wcsrchr(dir, L'\\'); if (!s) return 1; wcscpy(name, s + 1); *s = 0;
  swprintf(work, MAX_PATH * 2, L"%ls\\datos", dir);
  swprintf(target, MAX_PATH * 2, L"%ls\\%ls", work, name);
  if (GetFileAttributesW(target) == INVALID_FILE_ATTRIBUTES) swprintf(target, MAX_PATH * 2, L"%ls\\juego.exe", work);
  swprintf(line, MAX_PATH * 4, L"\"%ls\" %ls", target, cmd ? cmd : L"");
  STARTUPINFOW si; PROCESS_INFORMATION pi; ZeroMemory(&si, sizeof si); si.cb = sizeof si; ZeroMemory(&pi, sizeof pi);
  if (!CreateProcessW(target, line, NULL, NULL, FALSE, 0, NULL, work, &si, &pi)) {
    MessageBoxW(NULL, L"No se encontró la carpeta \"datos\" del juego. No la borres ni la cambies de sitio.", name, MB_ICONERROR);
    return 1;
  }
  CloseHandle(pi.hThread); CloseHandle(pi.hProcess);
  return 0;
}
