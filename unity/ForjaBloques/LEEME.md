# Forja Bloques para Unity

Programa tus objetos de Unity **con bloques**, igual que en Forja 2D, sin escribir código. Sirve para 2D y 3D (también con tus propios modelos).

## Instalar
- **Opción fácil:** descomprime `ForjaBloques_para_Assets.zip` y arrastra la carpeta `ForjaBloques` dentro de la carpeta `Assets` de tu proyecto.
- **Package Manager:** *Window > Package Manager > + > Add package from tarball…* y elige `com.forja.bloques-1.0.0.tgz`.

Funciona desde Unity 2020.3 hasta Unity 6, con el Input Manager clásico o con el Input System nuevo.

## Empezar en 1 minuto
1. Menú **GameObject > Forja > Ejemplo: jugador 3D que camina y salta** (o el de 2D).
2. Dale a **Play**: WASD o flechas para caminar y Espacio para saltar.
3. Se abre la ventana **Bloques Forja**. También la abres en **Window > Forja > Editor de bloques** (Ctrl+Shift+K).

## Cómo se usa
- Selecciona un objeto en la escena. Si no tiene bloques, toca **＋ Añadir Script de bloques**.
- **＋ Disparador**: cuándo pasa algo. Puede ser al empezar, cada cuadro, al pulsar una tecla, al chocar o tocar, al hacer clic, cada X segundos, al recibir un mensaje, en una función o al destruirse.
- A la izquierda están los bloques: **Movimiento, Control, Variables, Objetos, Sonido y animación** y **Escena**. **Arrástralos** dentro de un disparador, o haz clic en uno para ponerlo debajo del bloque elegido.
- Los huecos de colores son valores: escribe números o textos. La flechita **▾** cambia el tipo de valor, por ejemplo a una variable, una propiedad (posición, velocidad…), una operación, al azar, una condición, una tecla, el objeto con el que chocaste, el jugador…
- **⋯** en cada bloque sirve para duplicar, copiar, subir, bajar, desactivar o borrar. También puedes arrastrar los bloques para moverlos. Ctrl+Z deshace.
- **Saltar** y **Empujar** necesitan un *Rigidbody* (3D) o *Rigidbody2D* (2D). **Caminar con flechas/WASD** mueve en 2D o en 3D (en 3D, según hacia dónde mire la cámara).
- **Sonidos** y **Prefabs** se arrastran a las listas del componente *Script de bloques*. Después los eliges por su nombre en los bloques.
- **Al chocar / tocar** funciona con colliders normales y con triggers, en 2D y 3D. El objeto con el que chocaste está en el valor **El otro**.
- Las variables **globales** (🌐) las comparten todos los objetos. Desde tu C# se usan con `ForjaGlobals.Num("puntos")`.
- **Ver C#** muestra tu programa escrito en C# de Unity. Con **Guardar como script .cs** lo conviertes en un script normal para seguir en código.

## Traer bloques desde Forja 2D
En Forja 2D abre un script y toca **Ajustes > Copiar para Unity**. Luego, en la ventana Bloques Forja de Unity, toca **Pegar desde Forja**.
Los bloques de control, variables, matemáticas y condiciones funcionan igual. Las acciones propias de Forja 2D (por ejemplo los componentes Vida o Arma) no existen en Unity: se avisa en la consola.
Ojo: en Forja la Y crece hacia abajo y en Unity crece hacia arriba.

## Desde tus scripts de C#
```csharp
GetComponent<Forja.ForjaScript>().Llamar("miFuncion", 3);   // llama una función de bloques
Forja.ForjaScript.Broadcast("empezar");                     // envía un mensaje a todos
Forja.ForjaGlobals.Set("puntos", 10);                        // variables globales
```
